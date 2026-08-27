import Sources from './Sources';

const REFUSAL_TEXT = "That isn't covered by the documents you've uploaded.";

function UserMessage({ text }) {
  return (
    <div className="message-row message-row--user">
      <div className="bubble-user">{text}</div>
    </div>
  );
}

function ThinkingMessage() {
  return (
    <div className="message-row message-row--assistant">
      <div className="answer-card">
        <div className="thinking">
          <span className="dots" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
          Reading your documents…
        </div>
      </div>
    </div>
  );
}

function ErrorMessage({ text }) {
  return (
    <div className="message-row message-row--assistant">
      <div className="answer-card">
        <p className="error-line">{text}</p>
      </div>
    </div>
  );
}

function AnswerMessage({ data }) {
  const isRefusal = data.isRefusal;
  const hasSources = data.top3 && data.top3.length > 0;

  return (
    <div className="message-row message-row--assistant">
      <div className="answer-card">
        <p className={`answer-text ${isRefusal ? 'answer-text--refusal' : ''}`}>
          {isRefusal ? REFUSAL_TEXT : data.reply}
        </p>
        <div className="answer-meta-row">
          <span className="score-badge">
            score <span className="value">{data.score.toFixed(2)}</span>
          </span>
          {isRefusal && !hasSources && (
            <span className="refusal-note">Nothing scored high enough to use.</span>
          )}
        </div>
        {hasSources && <Sources hits={data.top3} />}
      </div>
    </div>
  );
}

function UploadMessage({ upload }) {
  const classes = ['upload-event'];
  if (upload.status === 'error') classes.push('is-error');
  if (upload.status === 'success') classes.push('is-success');

  return (
    <div className="upload-row">
      <div className={classes.join(' ')}>
        <span className="icon" aria-hidden="true">
          [＋]
        </span>
        <div className="body">
          <span className="filename">{upload.fileName}</span>
          {upload.status === 'uploading' && (
            <>
              <span className="status">Indexing…</span>
              <span className="progress-track">
                <span className="progress-fill" />
              </span>
            </>
          )}
          {upload.status === 'success' && (
            <span className="status">{upload.chunksStored} chunks indexed</span>
          )}
          {upload.status === 'error' && <span className="status">{upload.errorText}</span>}
        </div>
      </div>
    </div>
  );
}

export default function Message({ message }) {
  switch (message.role) {
    case 'user':
      return <UserMessage text={message.text} />;
    case 'upload':
      return <UploadMessage upload={message} />;
    case 'assistant':
      if (message.status === 'pending') return <ThinkingMessage />;
      if (message.status === 'error') return <ErrorMessage text={message.errorText} />;
      return <AnswerMessage data={message.data} />;
    default:
      return null;
  }
}
