// The walkie-talkie on the screen: who is calling, the words in English, and your answers (click, or keys Q and Z).
import { SPEAKERS } from '../game/simulation/radioLines.js';
import { answerRadio } from '../game/engines/radioEngine.js';

const KEYS = ['Q', 'Z'];
export default function RadioPanel({ call }) {
  if (!call) return null;
  return (
    <section className="radio" role="status" aria-live="polite" aria-label="Walkie-talkie" key={call.n}>
      <svg className="radio__set" viewBox="0 0 24 44" aria-hidden="true">
        <path d="M5 1h3v13H5z" />
        <rect x="3" y="13" width="18" height="30" rx="3" />
        <path className="radio__cut" d="M7 18h10v6H7zM7 29h10v1.6H7zM7 32.5h10v1.6H7zM7 36h10v1.6H7z" />
      </svg>
      <div className="radio__body">
        <p className="radio__from">{SPEAKERS[call.from]}</p>
        <p className="radio__text">{call.text}</p>
        {call.replies && (
          <div className="radio__replies">
            {call.replies.map((r, i) => (
              <button type="button" key={r.id} onClick={() => answerRadio(i)}>
                <kbd>{KEYS[i]}</kbd> {r.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
