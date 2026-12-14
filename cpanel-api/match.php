<?php
/**
 * SlabMatch AI Visual Embedding Matcher (Jina CLIP v2)
 * Upload this file to: https://designvault.org/slabmatch-api/match.php
 * Place config.php (with JINA_API_KEY) and slab-embeddings.json in the same folder.
 */

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, GET, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Accept');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

// Load API key from config.php (recommended on cPanel) or environment variable
$configPath = __DIR__ . '/config.php';
if (file_exists($configPath)) {
    require_once $configPath;
}

$apiKey = defined('JINA_API_KEY') ? JINA_API_KEY : (getenv('JINA_API_KEY') ?: '');
$embPath = __DIR__ . '/slab-embeddings.json';

// Health check: GET https://designvault.org/slabmatch-api/match.php?health=1
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $hasEmb = file_exists($embPath);
    $count = 0;
    if ($hasEmb) {
        $raw = @file_get_contents($embPath);
        $decoded = $raw ? @json_decode($raw, true) : null;
        if (is_array($decoded) && isset($decoded['slabs']) && is_array($decoded['slabs'])) {
            $count = count($decoded['slabs']);
        }
    }
    echo json_encode([
        'ok' => ($apiKey !== '' && $count > 0),
        'engine' => 'jina-clip-v2',
        'hasApiKey' => ($apiKey !== ''),
        'embeddingsLoaded' => $count,
    ]);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['engine' => 'client-fallback', 'error' => 'Method not allowed']);
    exit;
}

if ($apiKey === '' || !file_exists($embPath)) {
    echo json_encode([
        'engine' => 'client-fallback',
        'reason' => ($apiKey === '' ? 'missing_api_key' : 'missing_embeddings'),
    ]);
    exit;
}

$rawBody = file_get_contents('php://input');
$req = $rawBody ? json_decode($rawBody, true) : null;
$imageDataUrl = isset($req['imageDataUrl']) ? trim((string)$req['imageDataUrl']) : '';

if ($imageDataUrl === '' || !preg_match('#^data:image/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=\s]+$#i', $imageDataUrl)) {
    echo json_encode(['engine' => 'client-fallback', 'reason' => 'invalid_image']);
    exit;
}

// Load precomputed slab embeddings
$embJson = @file_get_contents($embPath);
$embData = $embJson ? @json_decode($embJson, true) : null;
if (!is_array($embData) || empty($embData['slabs'])) {
    echo json_encode(['engine' => 'client-fallback', 'reason' => 'empty_embeddings']);
    exit;
}

$dims = isset($embData['dimensions']) ? (int)$embData['dimensions'] : 512;
$model = isset($embData['model']) ? (string)$embData['model'] : 'jina-clip-v2';

// Request embedding for user's uploaded photo from Jina CLIP v2
$payload = json_encode([
    'model' => $model,
    'dimensions' => $dims,
    'normalized' => true,
    'embedding_type' => 'float',
    'input' => [
        ['image' => $imageDataUrl],
    ],
]);

$ch = curl_init('https://api.jina.ai/v1/embeddings');
curl_setopt_array($ch, [
    CURLOPT_POST => true,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT => 12,
    CURLOPT_CONNECTTIMEOUT => 5,
    CURLOPT_HTTPHEADER => [
        'Content-Type: application/json',
        'Authorization: Bearer ' . $apiKey,
    ],
    CURLOPT_POSTFIELDS => $payload,
]);

$resp = curl_exec($ch);
$httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
$curlErr = curl_error($ch);
curl_close($ch);

if ($resp === false || $httpCode < 200 || $httpCode >= 300) {
    echo json_encode([
        'engine' => 'client-fallback',
        'reason' => 'upstream_error',
        'status' => $httpCode,
        'detail' => $curlErr ?: substr((string)$resp, 0, 160),
    ]);
    exit;
}

$jina = json_decode($resp, true);
$qVec = $jina['data'][0]['embedding'] ?? null;
if (!is_array($qVec) || count($qVec) !== $dims) {
    echo json_encode(['engine' => 'client-fallback', 'reason' => 'bad_embedding']);
    exit;
}

// Ensure query vector is L2-normalized
$qNormSq = 0.0;
for ($i = 0; $i < $dims; $i++) {
    $v = (float)$qVec[$i];
    $qVec[$i] = $v;
    $qNormSq += $v * $v;
}
$qNorm = $qNormSq > 0 ? sqrt($qNormSq) : 1.0;
for ($i = 0; $i < $dims; $i++) {
    $qVec[$i] /= $qNorm;
}

// Compute cosine similarity against all precomputed slab photos (multi-photo per album)
// Keep the best-matching photo per slab code
$bestByCode = [];
foreach ($embData['slabs'] as $slab) {
    if (empty($slab['c']) || empty($slab['v']) || count($slab['v']) !== $dims) {
        continue;
    }
    $dot = 0.0;
    $sv = $slab['v'];
    for ($i = 0; $i < $dims; $i++) {
        $dot += $qVec[$i] * (float)$sv[$i];
    }
    $code = (string)$slab['c'];
    if (!isset($bestByCode[$code]) || $dot > $bestByCode[$code]['sim']) {
        $bestByCode[$code] = [
            'code' => $code,
            'name' => isset($slab['n']) ? (string)$slab['n'] : '',
            'img' => isset($slab['img']) ? (string)$slab['img'] : '',
            'sim' => $dot,
        ];
    }
}

$scored = array_values($bestByCode);
usort($scored, function ($a, $b) {
    if ($a['sim'] === $b['sim']) return 0;
    return ($a['sim'] < $b['sim']) ? 1 : -1;
});

// Pick top 4 diverse stone families (same rule as client-side matcher)
$seenFam = [];
$top = [];
foreach ($scored as $item) {
    $baseName = explode('|', $item['name'])[0];
    $fam = strtolower(trim(preg_replace('/\s+\d+\s*$/', '', $baseName)));
    if ($fam !== '' && isset($seenFam[$fam])) {
        continue;
    }
    if ($fam !== '') {
        $seenFam[$fam] = true;
    }
    $sim = $item['sim'];
    // Map CLIP cosine similarity (~0.45..0.92 for stone photos) to intuitive 60..98% score
    $score = (int)round(max(60, min(98, 60 + (($sim - 0.45) / 0.45) * 38)));
    if ($sim >= 0.80) {
        $reason = 'Very close veining & tone';
    } elseif ($sim >= 0.70) {
        $reason = 'Strong visual pattern match';
    } elseif ($sim >= 0.60) {
        $reason = 'Similar stone character';
    } else {
        $reason = 'Matching color palette';
    }
    $top[] = [
        'code' => $item['code'],
        'score' => $score,
        'similarity' => round($sim, 4),
        'reason' => $reason,
    ];
    if (count($top) >= 4) {
        break;
    }
}

if (empty($top)) {
    echo json_encode(['engine' => 'client-fallback', 'reason' => 'no_matches']);
    exit;
}

echo json_encode([
    'engine' => 'jina-clip-v2',
    'matches' => $top,
]);
