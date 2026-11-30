import type { ReaderArguments, ReaderArgumentHint, ReaderParameter, ReaderValueTable } from '@shared/readable-tests/types'

function inputValue(hint?: ReaderArgumentHint, title?: string) {
  if (hint?.kind === 'constant') return { text: hint.literal, source: 'Source constant' }
  if (hint?.kind === 'title' && title !== undefined && title.length >= hint.prefix.length + hint.suffix.length
    && title.startsWith(hint.prefix) && title.endsWith(hint.suffix)) {
    const text = title.slice(hint.prefix.length, title.length - hint.suffix.length)
    return { text: JSON.stringify(text), source: 'Recorded title text' }
  }
}

export function FlowInputs({ parameters, args, hints, recordedTitle }: {
  parameters: ReaderParameter[]; args?: string[]; hints?: ReaderArguments['argumentHints']; recordedTitle?: string
}) {
  const spread = args?.some(arg => arg.startsWith('...'))
  const positional = args !== undefined && !spread
  const extra = positional && !parameters.some(p => p.rest) ? args.slice(parameters.length) : []
  const hasDefaults = parameters.some(parameter => parameter.defaultValue !== undefined)
  return <details className="flow-inputs" open>
    <summary>{args ? 'Call inputs' : 'Function inputs'} <span>{parameters.length}</span></summary>
    <table aria-label="Function parameters">
      <thead><tr><th scope="col">Parameter</th>
        {positional ? <th scope="col">{hints || recordedTitle ? 'Value / expression' : 'Passed expression'}</th> : hasDefaults && <th scope="col">Default</th>}
      </tr></thead>
      <tbody>{parameters.map(({ name, type, defaultValue, rest, optional }, index) => {
        const supplied = positional ? (rest ? '[' + args.slice(index).join(', ') + ']' : args[index]) : undefined
        const value = positional && !rest && inputValue(hints?.[index], recordedTitle)
        return <tr key={index}>
          <th scope="row"><code>{rest && '...'}{name}{optional && '?'}</code>{type && <small>{type}</small>}</th>
          {positional ? <td>
            {value ? <><code>{value.text}</code><small>{value.source} · <code>{supplied}</code></small></>
              : supplied !== undefined && <code>{supplied}</code>}
            {recordedTitle && !value && supplied !== undefined && <small>Passed expression</small>}
            {defaultValue !== undefined && <small>Default <code>{defaultValue}</code></small>}
            {supplied === undefined && defaultValue === undefined && <small>Omitted</small>}
          </td> : hasDefaults && <td>{defaultValue !== undefined && <code>{defaultValue}</code>}</td>}
        </tr>
      })}</tbody>
    </table>
    {spread && <p>Call arguments <code>{args?.join(', ')}</code></p>}
    {extra.length > 0 && <p>Additional arguments <code>{extra.join(', ')}</code></p>}
  </details>
}

export function FlowValueDetails({ values, openSource, close }: { values: ReaderValueTable; openSource: () => void; close: () => void }) {
  return <section className="flow-value-details" aria-label={values.caption}>
    <header><strong>{values.caption}</strong><button type="button" onClick={openSource}>Open in Code</button>
      <button type="button" aria-label="Close value details" onClick={close}>×</button></header>
    <div className="flow-table-scroll" tabIndex={0}><table aria-label={values.caption}>
      <thead><tr>{values.columns.map((col, i) => <th key={i} scope="col">{col}</th>)}</tr></thead>
      <tbody>{values.rows.map(([input, value], i) => <tr key={i}><td>{input}</td><td>{value}</td></tr>)}</tbody>
    </table></div>
    {values.rows.length < values.total && <small>Showing {values.rows.length} of {values.total}. Open Code for all entries.</small>}
  </section>
}
