import type { MouseEvent } from 'react'
import type { ReaderCall } from '@shared/readable-tests/types'

export function FlowLabel({ label, calls = [], onCall }: {
  label: string
  calls?: ReaderCall[]
  onCall?: (call: ReaderCall, event: MouseEvent<HTMLButtonElement>) => void
}) {
  const pieces = [],
    pattern = /"(?:\\.|[^"\\])*"|(?<![\w])'(?:\\.|[^'\\])*'|(?<![\w$.])(?<callee>[$\p{ID_Start}][$\p{ID_Continue}]*)(?=\s*\()|^\w+|\b\d+(?:\.\d+)?\b(?:[ -](?:ms|s|seconds?|characters?)\b)?|\b(?:true|false|null|undefined|[A-Z][A-Z_]{2,})\b/gu
  const tokens = [...label.matchAll(pattern)]
  const linked = new Set<ReaderCall>()
  function link(call: ReaderCall, text: string) {
    return <button key={call.line + ':' + call.column} type="button" className="flow-call-link"
      aria-label={'Open definition of ' + call.name + ' at line ' + call.line + ', column ' + call.column}
      onClick={event => { event.stopPropagation(); onCall?.(call, event) }}>{text}</button>
  }
  let end = 0
  for (const match of tokens) {
    const word = match[0]
    pieces.push(label.slice(end, match.index))
    // A shortened caption can omit one of two same-name calls. In that case
    // leave the caption alone and expose the exact sites below it.
    const named = match.groups?.callee && calls.filter(call => call.name === word)
    const call = named && named.length === tokens.filter(token => token.groups?.callee === word).length
      ? named.find(site => !linked.has(site)) : undefined
    if (call && onCall) {
      linked.add(call)
      pieces.push(link(call, word))
    } else if (/^\d/.test(word)) {
      const number = word.match(/^\d+(?:\.\d+)?/)![0]
      pieces.push(
        <span className="diagram-measure" key={match.index}>
          <span className="diagram-number">{number}</span>
          {word.slice(number.length)}
        </span>
      )
    } else {
      pieces.push(
        <span
          key={match.index}
          className={
            match.index === 0
              ? 'diagram-verb'
              : /^['"]/.test(word) || /\bis\s+$/.test(label.slice(0, match.index)) || /\busing\s+$/.test(label.slice(0, match.index))
                ? 'diagram-string'
                : /^(true|false|null|undefined)$/.test(word) ? 'diagram-keyword' : undefined
          }
        >
          {word}
        </span>
      )
    }
    end = match.index + word.length
  }
  return (
    <>
      {pieces}
      {label.slice(end)}
      {onCall && calls.some(call => !linked.has(call)) && <span className="flow-call-sites">
        {calls.filter(call => !linked.has(call)).map(call => link(call, call.name + '()'))}
      </span>}
    </>
  )
}
