import {invoke} from '@tauri-apps/api/core';

export async function decodeExpression(data: ArrayBuffer, options: {repeatShort?: boolean} = {}) {
  const b = new Uint8Array(data);
  const type = b[0]===71 && b[1]===73 && b[2]===70 ? 'image/gif'
    : b[0]===137 && b[1]===80 ? 'image/png'
    : b[0]===255 && b[1]===216 ? 'image/jpeg' : '';
  if (!type || data.byteLength > 5*1024*1024) throw Error('Unsupported expression');
  const decoder = new ImageDecoder({data, type});
  const frames: HTMLCanvasElement[] = [];
  const times: number[] = [];
  try {
    await decoder.tracks.ready;
    const count = decoder.tracks.selectedTrack?.frameCount ?? 0;
    if (!count || count > 200) throw Error('Frame limit');
    let total = 0;
    for (let frameIndex=0; frameIndex<count; frameIndex++) {
      const {image} = await decoder.decode({frameIndex});
      try {
        const w=image.displayWidth, h=image.displayHeight;
        if (Math.max(w,h)>2048 || !w || !h) throw Error('Image size limit');
        const side = count===1 ? 420 : 256;
        const canvas=document.createElement('canvas');
        canvas.width=canvas.height=side;
        const ctx=canvas.getContext('2d')!;
        ctx.imageSmoothingQuality='high';
        const scale=side/Math.max(w,h);
        ctx.drawImage(image,(side-w*scale)/2,(side-h*scale)/2,w*scale,h*scale);
        const ms=count===1 ? 1000 : Math.max(20,(image.duration || 80000)/1000);
        total+=ms;
        if(total>10000) throw Error('Duration limit');
        times.push(ms);
        frames.push(canvas);
      } finally { image.close(); }
    }
    const totalDuration = times.reduce((a,b)=>a+b,0);
    if (options.repeatShort !== false && (totalDuration < 2000 || data.byteLength <= 100*1024)) {
      const repeat = Math.min(5, Math.max(3, Math.ceil(2000 / Math.max(1,totalDuration))));
      const originalFrames = frames.slice();
      const originalTimes = times.slice();
      frames.length = 0;
      times.length = 0;
      for (let n=0; n<repeat; n++) { frames.push(...originalFrames); times.push(...originalTimes); }
    }
    return {frames,times};
  } finally { decoder.close(); }
}

export async function customExpression(action:string) {
  try {
    const data=await invoke<ArrayBuffer>('custom_expression',{action});
    if(data.byteLength) return await decodeExpression(data);
  } catch {
    console.warn('Using built-in expression',action);
  }
}



