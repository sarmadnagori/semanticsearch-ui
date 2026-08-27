export default function DocumentChips({ documents }) {
  if (documents.length === 0) {
    return null;
  }

  return (
    <div>
      <div className="doc-chips">
        {documents.map((doc) => (
          <span className="doc-chip" key={doc.name}>
            <span className="dot" aria-hidden="true" />
            <span className="name">{doc.name}</span> · {doc.chunks} chunks
          </span>
        ))}
      </div>
      <p className="doc-chips-note">Indexed this session, in this browser only — not a full document list.</p>
    </div>
  );
}
