import type { ReaderParameter, ReaderValueTable } from '@shared/readable-tests/types'

export function FlowInputs({ parameters, args }: { parameters: ReaderParameter[]; args?: string[] }) {
  const spread = args?.findIndex(arg => arg.startsWith('...')) ?? -1
  const positional = args && spread === -1
  const extra = positional && !parameters.some(p => p.rest) ? args.slice(parameters.length) : []
  return <details className="flow-inputs" open>
    <summary>Inputs <span>{parameters.length}{args && ' · This call'}</span></summary>
    <dl>{parameters.map((parameter, index) => {
      const { name, type, defaultValue, rest, optional } = parameter
      const supplied = positional && (rest ? '[' + args.slice(index).join(', ') + ']' : args[index])
      return <div key={index}><dt><code>{rest && '...'}{name}{optional && '?'}{type && <small> · {type}</small>}</code></dt>
        <dd>{supplied ? <code>{supplied}</code> : positional ? defaultValue !== undefined ? 'Uses default' : 'Omitted' : null}
          {defaultValue !== undefined && <small>Default <code>{defaultValue}</code></small>}</dd></div>
    })}</dl>
    {spread >= 0 && <p>Call arguments <code>{args?.join(', ')}</code></p>}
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
