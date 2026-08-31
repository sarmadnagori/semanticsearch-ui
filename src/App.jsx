import { useEffect, useRef, useState } from 'react';
import MessageList from './components/MessageList';
import InputRow from './components/InputRow';
import DocumentChips from './components/DocumentChips';
import { askQuestion, uploadDocument, listDocuments, deleteDocument, isRefusal } from './api';

const NETWORK_ERROR_TEXT = "Couldn't reach the server. Check your connection and try again.";
const SERVER_ERROR_TEXT = 'Something went wrong on the server. Try again.';

export default function App() {
  const [messages, setMessages] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [questionValue, setQuestionValue] = useState('');
  const [asking, setAsking] = useState(false);
  const [uploadingCount, setUploadingCount] = useState(0);
  const [deletingName, setDeletingName] = useState(null);

  const idCounter = useRef(0);
  const textareaRef = useRef(null);
  // Mirrors `documents` for synchronous reads inside the sequential upload loop.
  // The backend is the source of truth — this is only ever set from a fetch.
  const docsRef = useRef([]);

  // Fetch the real index on mount, and again after every successful upload or
  // delete. Never patched optimistically: an upload that replaced an existing
  // document also changes that document's chunk count (frontend-spec §6.7).
  // On failure we keep whatever we last had — asking and uploading do not
  // depend on this list, so the rest of the app carries on regardless.
  const loadDocuments = async () => {
    const result = await listDocuments();
    if (!result.ok) return;
    const list = result.data.map((d) => ({ name: d.document_name, chunks: d.chunk_count }));
    docsRef.current = list;
    setDocuments(list);
  };

  useEffect(() => {
    // Fetching the document index on mount is the "synchronize with an external
    // system" case this rule exempts; the setState only runs after the await.
    // oxlint-disable-next-line react/set-state-in-effect
    void loadDocuments();
  }, []);

  const genId = () => `m${idCounter.current++}`;

  const patchMessage = (id, patch) => {
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  };

  const handleAsk = async () => {
    const question = questionValue.trim();
    if (!question || asking) return;

    setQuestionValue('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }

    const pendingId = genId();
    setMessages((prev) => [
      ...prev,
      { id: genId(), role: 'user', text: question },
      { id: pendingId, role: 'assistant', status: 'pending' },
    ]);
    setAsking(true);

    const result = await askQuestion(question);

    if (result.ok) {
      patchMessage(pendingId, {
        status: 'done',
        data: { ...result.data, isRefusal: isRefusal(result.data.reply) },
      });
    } else if (result.kind === 'network') {
      patchMessage(pendingId, { status: 'error', errorText: NETWORK_ERROR_TEXT });
    } else if (result.kind === 'server') {
      patchMessage(pendingId, {
        status: 'error',
        errorText: 'Something went wrong on our end. Try asking again.',
      });
    } else {
      patchMessage(pendingId, {
        status: 'error',
        errorText: result.detail || 'Something went wrong with that question. Try again.',
      });
    }

    setAsking(false);
    textareaRef.current?.focus();
  };

  const uploadOne = async (file) => {
    const msgId = genId();
    setMessages((prev) => [...prev, { id: msgId, role: 'upload', fileName: file.name, status: 'uploading' }]);
    setUploadingCount((c) => c + 1);

    const result = await uploadDocument(file);
    setUploadingCount((c) => c - 1);

    if (result.ok) {
      patchMessage(msgId, { status: 'success', chunksStored: result.data.chunks_stored });
      await loadDocuments();
      return;
    }

    let errorText;
    if (result.kind === 'network') {
      errorText = NETWORK_ERROR_TEXT;
    } else if (result.kind === 'server') {
      errorText = SERVER_ERROR_TEXT;
    } else {
      errorText = result.detail || 'Upload failed.';
    }
    patchMessage(msgId, { status: 'error', errorText });
  };

  const handleFilesSelected = async (files) => {
    for (const file of files) {
      // The overwrite check now covers everything in the index, not just this
      // session — docsRef reflects the last GET /documents (frontend-spec §6.2).
      const alreadyIndexed = docsRef.current.some((d) => d.name === file.name);
      if (alreadyIndexed) {
        const proceed = window.confirm(`Replace ${file.name}? Its existing content will be removed.`);
        if (!proceed) continue;
      }
      await uploadOne(file);
    }
  };

  const handleDeleteDocument = async (name, chunks) => {
    const noun = chunks === 1 ? 'chunk' : 'chunks';
    const proceed = window.confirm(
      `Delete ${name}? Its ${chunks} ${noun} will be removed from the index. This can't be undone.`
    );
    if (!proceed) return;

    setDeletingName(name);
    const result = await deleteDocument(name);
    setDeletingName(null);

    // A 404 means it was already gone — another tab or user removed it.
    // Refetch and carry on rather than showing an error (frontend-spec §6.7).
    if (result.ok || (result.kind === 'http' && result.status === 404)) {
      await loadDocuments();
      return;
    }

    window.alert(result.kind === 'network' ? NETWORK_ERROR_TEXT : SERVER_ERROR_TEXT);
  };

  return (
    <div className="page">
      <div className="page-inner">
        <header className="page-header">
          <p className="kicker">Cited answers only</p>
          <h1>Document Q&amp;A</h1>
          <p>Answers from your documents only</p>
        </header>
        <div className="panel">
          <MessageList messages={messages} />
          <InputRow
            ref={textareaRef}
            value={questionValue}
            onChange={setQuestionValue}
            onSubmit={handleAsk}
            asking={asking}
            uploadBusy={uploadingCount > 0}
            onFilesSelected={handleFilesSelected}
          />
          <DocumentChips
            documents={documents}
            deletingName={deletingName}
            onDelete={handleDeleteDocument}
          />
        </div>
      </div>
    </div>
  );
}
