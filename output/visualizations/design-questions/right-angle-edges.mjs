// Keep the reader's guide points: branch labels, loop lanes, and arrow tips
// are anchored there. Only the segments between these points need new bends.
const epsilon = 1e-6
const horizontal = (a,b) => Math.abs(a.y-b.y)<epsilon
const vertical = (a,b) => Math.abs(a.x-b.x)<epsilon

function overlap(a,b,low,high) {
  return Math.max(0,Math.min(Math.max(a,b),high)-Math.max(Math.min(a,b),low))
}

function lengthInside(a,b,node) {
  const across = horizontal(a,b)
  const offset = Math.abs(across?a.y-node.y:a.x-node.x)
  const halfDepth = (across?node.height:node.width)/2
  if (offset>=halfDepth-epsilon) return 0
  const center = across?node.x:node.y
  const halfSpan = (across?node.width:node.height)/2 *
    (node.shape==='decision'?1-offset/halfDepth:1)
  return overlap(across?a.x:a.y,across?b.x:b.y,center-halfSpan,center+halfSpan)
}

function alongSameLine(a,b,c,d) {
  if (horizontal(a,b) && horizontal(c,d) && horizontal(a,c))
    return overlap(a.x,b.x,Math.min(c.x,d.x),Math.max(c.x,d.x))
  if (vertical(a,b) && vertical(c,d) && vertical(a,c))
    return overlap(a.y,b.y,Math.min(c.y,d.y),Math.max(c.y,d.y))
  return 0
}

function followsPort(point,other,box) {
  if (!box || box.shape==='decision') return true
  if (Math.abs(Math.abs(point.x-box.x)-box.width/2)<epsilon) return horizontal(point,other)
  if (Math.abs(Math.abs(point.y-box.y)-box.height/2)<epsilon) return vertical(point,other)
  return true
}

function bends(a,b,boxes,occupied,source,target) {
  if (horizontal(a,b) || vertical(a,b)) return [b]
  const midX=(a.x+b.x)/2, midY=(a.y+b.y)/2
  const choices=[
    [{x:a.x,y:b.y},b], [{x:b.x,y:a.y},b],
    [{x:a.x,y:midY},{x:b.x,y:midY},b],
    [{x:midX,y:a.y},{x:midX,y:b.y},b],
  ]
  function cost(route) {
    let through=0, shared=0, previous=a
    for (const point of route) {
      for (const box of boxes) through+=lengthInside(previous,point,box)
      for (const [c,d] of occupied) shared+=alongSameLine(previous,point,c,d)
      previous=point
    }
    const badPorts=Number(!followsPort(a,route[0],source))+Number(!followsPort(b,route.at(-2),target))
    return [through,badPorts,shared,route.length]
  }
  return choices.map(route=>({route,cost:cost(route)})).sort((a,b)=>{
    for (let i=0;i<a.cost.length;i++) {
      const diff=a.cost[i]-b.cost[i]
      if (Math.abs(diff)>epsilon) return diff
    }
    return 0
  })[0].route
}

function placeLabel(edge,chart,segments,labels) {
  if (!edge.label || edge.junction) return edge
  const width=edge.label.length*7+6, height=15
  const positions=[{x:edge.x,y:edge.y}]
  for (let i=1;i<edge.points.length;i++) {
    const a=edge.points[i-1], b=edge.points[i]
    for (const fraction of [0.5,0.25,0.75]) {
      const x=a.x+(b.x-a.x)*fraction, y=a.y+(b.y-a.y)*fraction
      positions.push({x,y})
      if (horizontal(a,b)) positions.push({x,y:y-10},{x,y:y+10})
      else positions.push({x:x-width/2-4,y},{x:x+width/2+4,y})
    }
  }
  positions.sort((a,b)=>Math.hypot(a.x-edge.x,a.y-edge.y)-Math.hypot(b.x-edge.x,b.y-edge.y))
  const position=positions.find(({x,y})=>{
    if (x<width/2 || x+width/2>chart.width || y<height/2 || y+height/2>chart.height) return false
    if ([...chart.nodes,...labels].some(box=>Math.abs(box.x-x)*2<box.width+width && Math.abs(box.y-y)*2<box.height+height)) return false
    return !segments.some(({owner,a,b})=>owner!==edge && lengthInside(a,b,{x,y,width,height})>epsilon)
  }) ?? positions[0]
  labels.push({...position,width,height})
  return {...edge,...position}
}

export function rightAngleEdges(chart) {
  const boxes=new Map(chart.nodes.map(box=>[box.id,box]))
  const occupied=[]
  const edges=chart.edges.map(edge=>{
    const guides=edge.points
    const points=[guides[0]]
    for (let i=1;i<guides.length;i++) {
      points.push(...bends(guides[i-1],guides[i],chart.nodes,occupied,
        i===1?boxes.get(edge.from):undefined, i===guides.length-1?boxes.get(edge.to):undefined))
    }
    for (let i=1;i<points.length;i++) occupied.push([points[i-1],points[i]])
    return {...edge,points}
  })
  // A horizontal run can pass underneath a label that Dagre placed for a diagonal.
  // Keep each label on or beside its own connector, clear of the other routes.
  const segments=edges.flatMap(owner=>owner.points.slice(1).map((b,i)=>({owner,a:owner.points[i],b})))
  const labels=[]
  return {...chart,edges:edges.map(edge=>placeLabel(edge,chart,segments,labels))}
}

export function connectorPath(points) {
  if (!points.length) return ''
  const commands=[`M${points[0].x} ${points[0].y}`]
  for (let i=1;i<points.length;i++) {
    const point=points[i]
    commands.push(horizontal(points[i-1],point)?'H'+point.x:'V'+point.y)
  }
  return commands.join(' ')
}
