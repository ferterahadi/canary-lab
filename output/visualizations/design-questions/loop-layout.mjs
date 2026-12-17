import {diagramLayout as layoutReader} from '../../../shared/test-view/slim-flow.ts'
import {rightAngleEdges} from './right-angle-edges.mjs'
export {connectorPath as softLine} from './right-angle-edges.mjs'

// The exercise reserves a separate column for normal loop completion.
export function diagramLayout(nodes, topology, sidebar, contentHeights) {
  const chart = layoutReader(nodes, topology, sidebar, contentHeights)
  return rightAngleEdges(placeLoopExit(chart,topology,sidebar))
}

function placeLoopExit(chart,topology,sidebar) {
  const exits = chart.edges.filter(edge => edge.to === topology.exit)
  if (sidebar || exits.length !== 1 || exits[0].kind !== 'loop-exit') return chart

  const exit = exits[0]
  const bodyEdge = chart.edges.find(edge => edge.from === exit.from && edge.kind === 'loop-body')
  if (!bodyEdge) return chart
  const header = chart.nodes.find(node => node.id === exit.from)
  const end = chart.nodes.find(node => node.id === exit.to)
  const body = chart.nodes.find(node => node.id === bodyEdge.to)

  const margin = 12
  const column = Math.max(end.width, exit.label.length * 7) + 2 * margin
  const exitX = column / 2
  const exitY = body.y
  const flip = body.x < header.x
  const bodyX = x => column + (flip ? chart.width - x : x)
  const endTop = exitY - end.height / 2

  return {
    ...chart,
    width: column + chart.width,
    nodes: chart.nodes.map(node => node === end
      ? {...node, x:exitX, y:exitY}
      : {...node, x:bodyX(node.x)}),
    edges: chart.edges.map(edge => edge === exit ? {
      ...edge, x:exitX, y:(header.y + endTop) / 2,
      points:[
        {x:bodyX(header.x) - header.width / 2, y:header.y},
        {x:exitX, y:header.y},
        {x:exitX, y:endTop},
      ],
    } : {
      ...edge, x:bodyX(edge.x),
      points:edge.points.map(point => ({...point, x:bodyX(point.x)})),
    }),
  }
}
