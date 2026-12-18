import os
from PIL import Image
src='catalogue';dst='catalogue-thumbs';n=0;ob=0;nb=0
for root,_,files in os.walk(src):
    for f in files:
        if not f.lower().endswith(('.jpg','.jpeg','.png','.webp')): continue
        p=os.path.join(root,f); rel=os.path.relpath(p,src)
        out=os.path.join(dst,os.path.splitext(rel)[0]+'.jpg')
        if os.path.exists(out): continue
        os.makedirs(os.path.dirname(out),exist_ok=True)
        im=Image.open(p).convert('RGB'); im.thumbnail((640,640),Image.LANCZOS)
        im.save(out,'JPEG',quality=70,optimize=True,progressive=True)
        n+=1;ob+=os.path.getsize(p);nb+=os.path.getsize(out)
print(n,round(ob/1e6),'MB ->',round(nb/1e6),'MB')
