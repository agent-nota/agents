import { ExternalLink } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';
import { usePreferences } from '@/components/preferences-provider';
import { SurfaceIcon } from '@/components/surface-icon';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import {
  countAgentLocations,
  listAgentSections,
  listAgentSurfaces,
  selectQuickLinks,
  type AgentEntry,
} from '@/lib/catalog';
import { domainLabel } from '@/lib/i18n-resources';
import { AgentIcon } from './agent-icon';
import { Badge } from './ui/badge';

interface AgentCardProps {
  entry: AgentEntry;
}

function CardIconBadge({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            tabIndex={0}
            aria-label={label}
            className="pointer-events-auto inline-flex size-6 items-center justify-center rounded-md bg-neutral-100 text-neutral-600 ring-1 ring-neutral-200/80 ring-inset transition-colors hover:bg-neutral-200/70 hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-neutral-900 dark:bg-neutral-800/80 dark:text-neutral-300 dark:ring-neutral-700/80 dark:hover:bg-neutral-700/80 dark:hover:text-neutral-50 dark:focus-visible:outline-neutral-100"
          />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

export function AgentCard({ entry }: AgentCardProps) {
  const { t } = useTranslation();
  const { language } = usePreferences();
  const location = useLocation();
  const { record } = entry;
  const { identity } = record;

  const surfaces = listAgentSurfaces(identity);
  const sections = listAgentSections(record);
  const locationCount = countAgentLocations(record);
  const quickLinks = selectQuickLinks(identity.links);

  return (
    <article className="group relative isolate flex h-full flex-col rounded-xl border border-neutral-200 bg-white p-4 shadow-sm transition duration-150 hover:-translate-y-0.5 hover:border-neutral-300 hover:shadow-md dark:border-neutral-800 dark:bg-neutral-900 dark:hover:border-neutral-700">
      {/* 覆盖整张卡片的详情入口；界面图标与快捷外链作为并列元素浮在它上方，避免嵌套链接。 */}
      <Link
        to={{ pathname: `/agent/${entry.id}`, search: location.search }}
        aria-label={identity.display_name}
        className="absolute inset-0 z-0 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 dark:focus-visible:outline-neutral-100"
      />

      <div className="pointer-events-none relative z-10 flex min-w-0 flex-1 flex-col">
        <div className="flex items-start gap-3">
          <AgentIcon icon={record.icon} name={identity.display_name} />

          <div className="min-w-0 flex-1">
            <h2 className="truncate text-sm font-semibold text-neutral-900 dark:text-neutral-100">
              <bdi dir="ltr">{identity.display_name}</bdi>
            </h2>
            <p className="mt-0.5 truncate font-mono text-xs text-neutral-500 dark:text-neutral-400">
              <bdi dir="ltr">{entry.id}</bdi>
            </p>
          </div>
        </div>

        {identity.description ? (
          <p dir="auto" className="mt-3 line-clamp-2 text-xs leading-5 text-neutral-600 dark:text-neutral-400">
            {identity.description}
          </p>
        ) : null}

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {surfaces.map((surface) => (
            <CardIconBadge key={surface} label={domainLabel(language, 'surface', surface)}>
              <SurfaceIcon surface={surface} className="size-3.5" />
            </CardIconBadge>
          ))}
        </div>

        {sections.length > 0 ? (
          <div className="mt-2 flex flex-wrap items-center gap-1">
            {sections.map(({ name }) => (
              <Badge key={name} variant="secondary">
                {domainLabel(language, 'section', name)}
              </Badge>
            ))}
          </div>
        ) : null}

        <div className="mt-auto pt-3 text-[11px] text-neutral-400 dark:text-neutral-500">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
            <span className="font-mono">{t('card.locations', { count: locationCount })}</span>
            <span aria-hidden="true">·</span>
            <span>{identity.vendor.name}</span>
          </div>

          {quickLinks.length > 0 ? (
            <div className="-ms-1.5 mt-1 flex flex-wrap items-center gap-1">
              {quickLinks.map((link) => (
                <a
                  key={link.key}
                  href={link.url}
                  target="_blank"
                  rel="noreferrer"
                  className="pointer-events-auto inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
                >
                  {domainLabel(language, 'link', link.key)}
                  <ExternalLink className="size-3" aria-hidden="true" />
                </a>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </article>
  );
}
