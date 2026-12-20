export type Box = { x:number; y:number; w:number; h:number }
export function parseViewBox(value:string):Box {
  const [x,y,w,h] = value.trim().split(/[\s,]+/).map(Number)
  return {x,y,w,h}
}

export function bboxOfPath(path:string):Box {
  const tokens = path.match(/[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:e[+-]?\d+)?|[a-z]/gi) ?? []
  let x=0,y=0,startX=0,startY=0,left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity
  let command="", index=0
  function include(a:number,b:number) {
    left=Math.min(left,a)
    top=Math.min(top,b)
    right=Math.max(right,a)
    bottom=Math.max(bottom,b)
  }
  const read=()=>Number(tokens[index++])
  while(index<tokens.length) {
    if (/^[a-z]$/i.test(tokens[index])) command=tokens[index++]
    const type=command.toUpperCase()
    const dx=type===command?0:x, dy=type===command?0:y
    if(type==="Z") {
      x=startX
      y=startY
      command=""
    } else if(type==="H") x=dx+read()
    else if(type==="V") y=dy+read()
    else {
      if(!command || !"MLCQSTA".includes(type)) throw Error("Unsupported path")
      if(type==="A") index+=5
      if(type==="C") include(dx+read(),dy+read())
      if("CQS".includes(type)) include(dx+read(),dy+read())
      x=dx+read()
      y=dy+read()
      if(type==="M") {
        startX=x
        startY=y
        command=command==="M"?"L":"l"
      }
    }
    include(x,y)
  }
  return {x:left,y:top,w:right-left,h:bottom-top}
}
