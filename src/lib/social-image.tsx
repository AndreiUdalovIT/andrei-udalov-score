import { ImageResponse } from 'next/og';

export const socialImageSize = { width: 1200, height: 630 };

const teamColors = ['#56addf', '#ffa354'] as const;

export function renderSocialImage({
  label,
  teams,
  detail,
}: {
  label: string;
  teams: readonly [string, string];
  detail: string;
}) {
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '56px 66px',
        background: '#0f1215',
        color: '#f0f3f5',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          color: '#aeb7c2',
          fontSize: 26,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 14,
            color: '#f0f3f5',
          }}
        >
          <span
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 48,
              height: 48,
              borderRadius: 13,
              background: '#aa91fc',
              color: '#18132a',
              fontSize: 20,
            }}
          >
            AU
          </span>
          <span>Udalov Score</span>
        </div>
        <span style={{ maxWidth: 480, lineClamp: 1 }}>{label}</span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {teams.map((name, index) => (
          <div
            key={index}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 24,
              height: 138,
              padding: '10px 24px',
              borderRadius: 22,
              border: '1px solid #2a3036',
              background: '#171b20',
            }}
          >
            <span
              style={{
                flexShrink: 0,
                width: 8,
                height: 68,
                borderRadius: 4,
                background: teamColors[index],
              }}
            />
            <span
              style={{
                flex: 1,
                fontSize: name.length > 42 ? 43 : 54,
                lineHeight: 1.15,
                lineClamp: 2,
                wordBreak: 'break-word',
              }}
            >
              {name}
            </span>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', color: '#aeb7c2', fontSize: 24 }}>{detail}</div>
    </div>,
    socialImageSize,
  );
}
