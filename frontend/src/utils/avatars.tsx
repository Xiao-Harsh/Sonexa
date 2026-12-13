import { Atom, AudioLines, Guitar, Headphones, Music } from 'lucide-react';

const mascots = [
  { key: 'mascot1', label: 'Music notes', Icon: Music, background: 'linear-gradient(140deg, #f58bcf, #a54edb 52%, #679cff)' },
  { key: 'mascot2', label: 'Headphones', Icon: Headphones, background: 'linear-gradient(140deg, #38c8ee, #2365c8 52%, #16285f)' },
  { key: 'mascot3', label: 'Orbit', Icon: Atom, background: 'radial-gradient(circle at 38% 30%, #ae4ab0, #532b90 50%, #15112f)' },
  { key: 'mascot4', label: 'Sound wave', Icon: AudioLines, background: 'linear-gradient(140deg, #ffab38, #ea493e 55%, #a32346)' },
  { key: 'mascot5', label: 'Guitar', Icon: Guitar, background: 'linear-gradient(140deg, #30d6ae, #048974 52%, #064338)' },
];

function resolveMascot(key: string) {
  return mascots.find(item => item.key === key) ?? mascots[0];
}

export function AvatarRenderer({ avatarKey }: { avatarKey: string }) {
  const { Icon, background } = resolveMascot(avatarKey);
  return (
    <span aria-hidden="true" className="grid size-full place-items-center rounded-full text-white" style={{ background }}>
      <Icon className="size-[56%]" strokeWidth={2} />
    </span>
  );
}

export function AvatarPicker({ value, onChange }: { value: string; onChange: (key: string) => void }) {
  const selected = resolveMascot(value).key;
  return (
    <div role="group" aria-label="Profile mascot" className="mx-auto grid w-full max-w-80 grid-cols-5 gap-1.5 sm:mx-0 sm:gap-2.5">
      {mascots.map(({ key, label }) => (
        <button
          key={key}
          type="button"
          title={label}
          aria-label={label}
          aria-pressed={selected === key}
          onClick={() => onChange(key)}
          className="aspect-square w-full min-w-0 rounded-full border-2 border-transparent p-0.5 transition-colors hover:border-white/40 aria-pressed:border-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
        >
          <AvatarRenderer avatarKey={key} />
        </button>
      ))}
    </div>
  );
}
