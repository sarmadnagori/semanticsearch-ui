import { useEffect, useRef } from 'react';
import Message from './Message';

function EmptyState() {
  return (
    <div className="empty-state">
      <span className="mark" aria-hidden="true">
        §
      </span>
      <p>
        <strong>Upload a document to get started.</strong>
        <br />
        Supports .txt, .pdf, and .docx.
      </p>
    </div>
  );
}

export default function MessageList({ messages }) {
  const scrollRef = useRef(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages]);

  return (
    <div className="conversation" ref={scrollRef}>
      {messages.length === 0 ? (
        <EmptyState />
      ) : (
        messages.map((message) => <Message key={message.id} message={message} />)
      )}
    </div>
  );
}
