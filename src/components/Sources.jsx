import { useState } from 'react';

function ChunkQuote({ text }) {
  const [expanded, setExpanded] = useState(false);
  // A rough heuristic for "does this need a clamp at all" — avoids showing
  // an expand affordance on chunks that already fit in three lines.
  const isLong = text.length > 220 || text.split('\n').length > 3;

  return (
    <>
      <p className={`citation-quote ${!expanded && isLong ? 'is-clamped' : ''}`}>{text}</p>
      {isLong && (
        <button
          type="button"
          className="citation-expand"
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded ? 'Show less' : 'Show full chunk'}
        </button>
      )}
    </>
  );
}

function Citation({ index, hit }) {
  return (
    <li className="citation">
      <div className="citation-index" aria-hidden="true">
        {String(index + 1).padStart(2, '0')}
      </div>
      <div className="citation-body">
        <div className="citation-meta">
          <span className="doc-name">{hit.document_name}</span>
          <span className="sep">·</span>
          <span>chunk {hit.chunk_index}</span>
          <span className="sep">·</span>
          <span>{hit.score.toFixed(2)}</span>
        </div>
        <ChunkQuote text={hit.text} />
      </div>
    </li>
  );
}

export default function Sources({ hits }) {
  const [open, setOpen] = useState(false);

  if (!hits || hits.length === 0) {
    return null;
  }

  return (
    <div className="sources">
      <button
        type="button"
        className="sources-toggle"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="chevron" aria-hidden="true">
          ▸
        </span>
        Sources ({hits.length})
      </button>
      {open && (
        <ul className="sources-list">
          {hits.map((hit, i) => (
            <Citation key={`${hit.document_name}-${hit.chunk_index}-${i}`} index={i} hit={hit} />
          ))}
        </ul>
      )}
    </div>
  );
}
