import { Code2, Globe, Monitor, Sparkles, Terminal, type LucideIcon } from 'lucide-react';

const SURFACE_ICONS: Record<string, LucideIcon> = {
  cli: Terminal,
  ide: Code2,
  desktop: Monitor,
  web: Globe,
};

export function SurfaceIcon({ surface, className }: { surface: string; className?: string }) {
  const Icon = SURFACE_ICONS[surface] ?? Sparkles;
  return <Icon className={className} aria-hidden="true" />;
}
