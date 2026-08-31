export default function DocumentChips({ documents, deletingName, onDelete }) {
  // No chip row, no "0 documents", no error when the index is empty — the
  // empty state in the conversation area stands alone (frontend-spec §6.7).
  if (documents.length === 0) {
    return null;
  }

  return (
    <div className="doc-chips-wrap">
      {/* The index is global — never "your documents" (frontend-spec §3.4). */}
      <p className="doc-chips-label">Indexed documents</p>
      <div className="doc-chips">
        {documents.map((doc) => {
          const deleting = deletingName === doc.name;
          return (
            <span className="doc-chip" key={doc.name}>
              <span className="dot" aria-hidden="true" />
              <span className="name">{doc.name}</span>
              <span className="count"> · {doc.chunks} chunks</span>
              <button
                type="button"
                className="doc-chip-delete"
                aria-label={`Delete ${doc.name} from the index`}
                disabled={deleting}
                onClick={() => onDelete(doc.name, doc.chunks)}
              >
                {deleting ? '·' : '×'}
              </button>
            </span>
          );
        })}
      </div>
    </div>
  );
}
