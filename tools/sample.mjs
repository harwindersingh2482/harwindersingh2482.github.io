import sharp from 'sharp';
for (const f of ['photo-shirt','photo-blazer','photo-mic']) {
  const { data, info } = await sharp(`blender/textures/${f}.webp`).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const px=(x,y)=>{let r=0,g=0,b=0,n=0;for(let j=-6;j<=6;j++)for(let i=-6;i<=0;i++){const X=Math.min(info.width-1,Math.max(0,x+i)),Y=Math.min(info.height-1,Math.max(0,y+j));const k=(Y*info.width+X)*3;r+=data[k];g+=data[k+1];b+=data[k+2];n++}return '#'+[r,g,b].map(v=>Math.round(v/n).toString(16).padStart(2,'0')).join('')};
  console.log(f, info.width, info.height, 'right edge:', [0,.15,.3,.45,.6,.75,.9,1].map(t=>px(info.width-1,Math.round(t*(info.height-1)))).join(' '));
}
