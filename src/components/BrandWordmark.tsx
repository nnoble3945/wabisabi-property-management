/** Shared wordmark: both lines always use the same computed width. */
const descriptor = 'PROPERTY MANAGEMENT';

export default function BrandWordmark() {
  return (
    <div className="brand-lockup">
      <span className="brand-wordmark">wabi sabi</span>
      <span className="sr-only">Property management</span>
      <span className="brand-descriptor" aria-hidden="true">
        {Array.from(descriptor, (character, index) => (
          <span key={index}>{character === ' ' ? '\u00a0' : character}</span>
        ))}
      </span>
    </div>
  );
}
