import { ArrowLeft, ExternalLink } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useParams } from 'react-router';
import { AgentCodePanel } from '@/components/agent-code-panel';
import { AgentIcon } from '@/components/agent-icon';
import { AgentIconVariants } from '@/components/agent-icon-variants';
import { CopyButton } from '@/components/copy-button';
import { usePreferences } from '@/components/preferences-provider';
import { SurfaceIcon } from '@/components/surface-icon';
import { TopBar } from '@/components/top-bar';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { agentDictionary } from '@/data/agents';
import {
  agentPathEntries,
  countAgentLocations,
  findAgent,
  listAgentLinks,
  listAgentPlatforms,
  listAgentSections,
  listAgentSurfaces,
  resolveStaticMirrorUrl,
  type AgentEntry,
  type AgentLocation,
  type AgentSection,
  type PathKey,
} from '@/lib/catalog';
import { domainLabel } from '@/lib/i18n-resources';
import { NotFoundPage } from './not-found-page';

const base = import.meta.env.BASE_URL;

const PATH_LABEL_KEYS: Record<
  PathKey,
  'agent.pathDefault' | 'agent.pathDarwin' | 'agent.pathLinux' | 'agent.pathWin32'
> = {
  default: 'agent.pathDefault',
  darwin: 'agent.pathDarwin',
  linux: 'agent.pathLinux',
  win32: 'agent.pathWin32',
};

export function AgentPage() {
  const { id } = useParams();
  const entry = findAgent(agentDictionary, id);

  // 归档记录不在活跃字典里，与未知 id 一样落到未找到页面。
  if (!entry) {
    return <NotFoundPage />;
  }

  return <AgentDetail key={entry.id} entry={entry} />;
}

function LocationCard({ location, index }: { location: AgentLocation; index: number }) {
  const { t } = useTranslation();
  const { language } = usePreferences();

  return (
    <li className="rounded-lg border border-neutral-200 bg-white p-3 dark:border-neutral-800 dark:bg-neutral-900">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="font-mono text-[10px] text-neutral-400 dark:text-neutral-500">#{index + 1}</span>
        <Badge variant="secondary">{domainLabel(language, 'scope', location.scope)}</Badge>
        <Badge variant="outline">{domainLabel(language, 'kind', location.kind)}</Badge>
        {location.kind === 'file' && location.format ? (
          <Badge variant="secondary">{domainLabel(language, 'format', location.format)}</Badge>
        ) : null}
        <span className="ms-auto flex flex-wrap items-center gap-1">
          {location.surfaces.map((surface) => (
            <Badge key={surface} variant="secondary">
              <SurfaceIcon surface={surface} className="size-3" />
              {domainLabel(language, 'surface', surface)}
            </Badge>
          ))}
        </span>
      </div>

      {location.description ? (
        <p dir="auto" className="mt-2 text-xs leading-5 text-neutral-600 dark:text-neutral-400">
          {location.description}
        </p>
      ) : null}

      <dl className="mt-3 grid grid-cols-1 gap-1 text-[11px] sm:grid-cols-2">
        {agentPathEntries(location).map(({ key, value }) => (
          <div key={key} className="flex min-w-0 gap-2">
            <dt className="w-16 shrink-0 text-neutral-400 dark:text-neutral-500">{t(PATH_LABEL_KEYS[key])}</dt>
            <dd
              dir="ltr"
              className={
                value === undefined
                  ? 'italic text-neutral-400 dark:text-neutral-500'
                  : 'break-all font-mono text-neutral-700 dark:text-neutral-300'
              }
            >
              {value ?? t('agent.pathUsesDefault')}
            </dd>
          </div>
        ))}
      </dl>
    </li>
  );
}

function SectionCard({ name, section }: { name: string; section: AgentSection }) {
  const { t } = useTranslation();
  const { language } = usePreferences();
  const links = listAgentLinks(section.links);

  return (
    <section className="mt-8" aria-labelledby={`agent-section-${name}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={`agent-section-${name}`} className="text-lg font-semibold tracking-tight">
          {domainLabel(language, 'section', name)}
        </h2>
        <span className="font-mono text-[11px] text-neutral-400 dark:text-neutral-500">
          {t('agent.lastVerified')}: {section.last_verified}
        </span>
      </div>

      {section.description ? (
        <p dir="auto" className="mt-1 text-xs leading-5 text-neutral-500 dark:text-neutral-400">
          {section.description}
        </p>
      ) : null}

      {section.precedence && section.precedence.length > 0 ? (
        <div className="mt-3 rounded-lg border border-neutral-200 bg-neutral-50/60 px-3 py-2 dark:border-neutral-800 dark:bg-neutral-900/60">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
              {t('agent.precedenceLabel')}
            </span>
            {section.precedence.map((scope, index) => (
              <span key={scope} className="flex items-center gap-1.5">
                {index > 0 ? (
                  <span aria-hidden="true" className="text-neutral-300 dark:text-neutral-600">
                    &gt;
                  </span>
                ) : null}
                <Badge variant="secondary">{domainLabel(language, 'scope', scope)}</Badge>
              </span>
            ))}
          </div>
          <p className="mt-1 text-[11px] leading-4 text-neutral-400 dark:text-neutral-500">
            {t('agent.precedenceHint')}
          </p>
        </div>
      ) : null}

      {links.length > 0 ? (
        <div className="mt-3">
          <h3 className="text-xs font-medium text-neutral-500 dark:text-neutral-400">{t('agent.sectionLinksTitle')}</h3>
          <ul className="mt-1.5 flex flex-wrap gap-1.5">
            {links.map((link) => (
              <li key={`${link.key}-${link.url}`} className="min-w-0">
                <a
                  href={link.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-md border border-neutral-200 bg-white px-2 py-1 text-[11px] font-medium text-neutral-700 transition-colors hover:border-neutral-300 hover:bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:border-neutral-700 dark:hover:bg-neutral-800/60"
                >
                  {link.title ?? domainLabel(language, 'link', link.key)}
                  <ExternalLink className="size-3 text-neutral-400" aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="mt-3">
        <h3 className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
          {t('agent.locationsTitle')} ({section.locations.length})
        </h3>
        <ul className="mt-1.5 space-y-2">
          {section.locations.map((location, index) => (
            <LocationCard key={index} location={location} index={index} />
          ))}
        </ul>
      </div>
    </section>
  );
}

function AgentDetail({ entry }: { entry: AgentEntry }) {
  const { t } = useTranslation();
  const { language } = usePreferences();
  const location = useLocation();
  const { record } = entry;
  const { identity } = record;

  const links = listAgentLinks(identity.links);
  const sections = listAgentSections(record);
  const surfaces = listAgentSurfaces(identity);
  const platforms = listAgentPlatforms(identity);
  const locationCount = countAgentLocations(record);

  return (
    <div className="min-h-dvh">
      <TopBar />

      <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        <Link
          to={{ pathname: '/', search: location.search }}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-500 transition-colors hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100"
        >
          <ArrowLeft className="size-3.5 rtl:rotate-180" aria-hidden="true" />
          {t('agent.backToCatalog')}
        </Link>

        <header className="mt-5 flex flex-wrap items-start gap-4 rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm dark:border-neutral-800 dark:bg-neutral-900">
          <AgentIcon icon={record.icon} name={identity.display_name} size="lg" />

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight">
                <bdi dir="ltr">{identity.display_name}</bdi>
              </h1>
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-1">
              <span dir="ltr" className="font-mono text-sm text-neutral-500 dark:text-neutral-400">
                {entry.id}
              </span>
              <CopyButton
                value={entry.id}
                label={t('agent.copyId')}
                copiedLabel={t('common.copied')}
                className="size-6"
              />
            </div>

            <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-1 text-[11px] sm:grid-cols-2">
              <div className="flex gap-2">
                <dt className="text-neutral-400 dark:text-neutral-500">{t('agent.vendor')}</dt>
                <dd className="text-neutral-700 dark:text-neutral-300">{identity.vendor.name}</dd>
              </div>
              <div className="flex gap-2">
                <dt className="text-neutral-400 dark:text-neutral-500">{t('agent.lastVerified')}</dt>
                <dd className="font-mono text-neutral-700 dark:text-neutral-300">{identity.last_verified}</dd>
              </div>
              {identity.aliases && identity.aliases.length > 0 ? (
                <div className="flex gap-2 sm:col-span-2">
                  <dt className="text-neutral-400 dark:text-neutral-500">{t('agent.aliases')}</dt>
                  <dd className="flex flex-wrap gap-1">
                    {identity.aliases.map((alias) => (
                      <code
                        key={alias}
                        dir="ltr"
                        className="rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-[10px] text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300"
                      >
                        {alias}
                      </code>
                    ))}
                  </dd>
                </div>
              ) : null}
            </dl>

            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {surfaces.map((surface) => (
                <Badge key={surface} variant="secondary">
                  <SurfaceIcon surface={surface} className="size-3" />
                  {domainLabel(language, 'surface', surface)}
                </Badge>
              ))}
              {platforms.map((platform) => (
                <Badge key={platform} variant="outline">
                  {domainLabel(language, 'platform', platform)}
                </Badge>
              ))}
              <span className="ms-1 text-[11px] text-neutral-400 dark:text-neutral-500">
                {t('card.locations', { count: locationCount })}
              </span>
            </div>

            {identity.description ? (
              <p dir="auto" className="mt-3 max-w-2xl text-sm leading-6 text-neutral-600 dark:text-neutral-400">
                {identity.description}
              </p>
            ) : null}
          </div>
        </header>

        <section className="mt-8" aria-labelledby="agent-links-heading">
          <h2 id="agent-links-heading" className="text-lg font-semibold tracking-tight">
            {t('agent.linksTitle')}
          </h2>

          <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {links.map((link) => (
              <li key={`${link.key}-${link.url}`} className="min-w-0">
                <a
                  href={link.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex h-full flex-col rounded-lg border border-neutral-200 bg-white px-3 py-2 transition-colors hover:border-neutral-300 hover:bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-900 dark:hover:border-neutral-700 dark:hover:bg-neutral-800/60"
                >
                  <span className="flex items-center justify-between gap-2 text-xs font-medium text-neutral-800 dark:text-neutral-200">
                    {link.title ?? domainLabel(language, 'link', link.key)}
                    <ExternalLink className="size-3.5 text-neutral-400" aria-hidden="true" />
                  </span>
                  <span
                    dir="ltr"
                    className="mt-1 truncate text-left font-mono text-[11px] text-neutral-400 dark:text-neutral-500"
                  >
                    {link.url}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>

        {sections.map(({ name, section }) => (
          <SectionCard key={name} name={name} section={section} />
        ))}

        <AgentIconVariants id={entry.id} name={identity.display_name} icon={record.icon} />

        <AgentCodePanel entry={entry} />

        <div className="mt-8 flex flex-wrap items-center gap-2 border-t border-neutral-200 pt-5 dark:border-neutral-800">
          <a
            className={buttonVariants({ variant: 'ghost', size: 'sm' })}
            href={resolveStaticMirrorUrl(base, 'schema/agent.schema.json')}
            target="_blank"
            rel="noreferrer"
          >
            {t('agent.schema')}
            <ExternalLink className="size-3.5" aria-hidden="true" />
          </a>
        </div>
      </main>
    </div>
  );
}
