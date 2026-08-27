import { forwardRef, useRef } from 'react';

const InputRow = forwardRef(function InputRow(
  { value, onChange, onSubmit, asking, uploadBusy, onFilesSelected },
  textareaRef
) {
  const fileInputRef = useRef(null);

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      onSubmit();
    }
  };

  const handleInput = (e) => {
    onChange(e.target.value);
    const el = e.target;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  };

  const handleFileChange = (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length > 0) {
      onFilesSelected(files);
    }
  };

  const canSend = value.trim().length > 0 && !asking;

  return (
    <div className="input-row">
      <input
        ref={fileInputRef}
        type="file"
        accept=".txt,.pdf,.docx"
        multiple
        hidden
        onChange={handleFileChange}
      />
      <button
        type="button"
        className="icon-button"
        aria-label="Upload documents"
        disabled={uploadBusy}
        onClick={() => fileInputRef.current?.click()}
      >
        +
      </button>
      <textarea
        ref={textareaRef}
        className="question-input"
        rows={1}
        placeholder="Ask about your documents"
        value={value}
        disabled={asking}
        onChange={handleInput}
        onKeyDown={handleKeyDown}
        aria-label="Ask a question"
      />
      <button
        type="button"
        className="icon-button icon-button--send"
        aria-label="Send question"
        disabled={!canSend}
        onClick={onSubmit}
      >
        {asking ? <span className="spinner" aria-hidden="true" /> : '→'}
      </button>
    </div>
  );
});

export default InputRow;
