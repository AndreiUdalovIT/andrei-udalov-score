import { ImageResponse } from 'next/og';

export const socialImageSize = { width: 1200, height: 630 };

const teamColors = ['#56addf', '#ffa354'] as const;
const crestOrigin = 'https://crests.football-data.org';
const maxCrestBytes = 512 * 1024;

type SocialImageTeam = {
  name: string;
  crest?: string | null;
  tla?: string | null;
};

async function loadCrest(src: string | null | undefined) {
  if (!src) return null;

  try {
    const url = new URL(src);
    if (url.origin !== crestOrigin) return null;

    const response = await fetch(url, {
      redirect: 'error',
      signal: AbortSignal.timeout(2500),
      next: { revalidate: 86400 },
    });
    const type = response.headers.get('content-type')?.split(';', 1)[0];
    if (!response.ok || (type !== 'image/png' && type !== 'image/svg+xml')) {
      return null;
    }
    if (Number(response.headers.get('content-length')) > maxCrestBytes) {
      return null;
    }

    const data = await response.arrayBuffer();
    if (data.byteLength === 0 || data.byteLength > maxCrestBytes) return null;

    return `data:${type};base64,${Buffer.from(data).toString('base64')}`;
  } catch {
    return null;
  }
}

export async function renderSocialImage({
  label,
  teams,
  detail,
}: {
  label: string;
  teams: readonly [SocialImageTeam, SocialImageTeam];
  detail: string;
}) {
  const crests = await Promise.all(teams.map(({ crest }) => loadCrest(crest)));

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
        {teams.map(({ name, tla }, index) => (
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
            <div
              style={{
                display: 'flex',
                flexShrink: 0,
                alignItems: 'center',
                justifyContent: 'center',
                width: 84,
                height: 84,
                color: '#b8c2ce',
                fontSize: 24,
              }}
            >
              {crests[index] ? (
                // eslint-disable-next-line @next/next/no-img-element -- ImageResponse uses embedded image data.
                <img
                  src={crests[index]}
                  width={64}
                  height={64}
                  style={{ objectFit: 'contain' }}
                  alt=""
                />
              ) : (
                tla || '—'
              )}
            </div>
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
