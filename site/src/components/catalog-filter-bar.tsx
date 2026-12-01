import { Building2, ChevronDown, Filter, RotateCcw, Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { usePreferences } from '@/components/preferences-provider';
import { SegmentedControl, type SegmentedOption } from '@/components/segmented-control';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  KNOWN_PLATFORMS,
  KNOWN_SECTIONS,
  KNOWN_SURFACES,
  hasActiveCatalogFilters,
  type CatalogFacets,
  type CatalogFilters,
} from '@/lib/catalog';
import { domainLabel } from '@/lib/i18n-resources';
import type { IconMode } from '@/lib/preferences';
import { cn } from '@/lib/utils';

const SEARCH_DEBOUNCE_MS = 300;

interface CatalogFilterBarProps {
  filters: CatalogFilters;
  facets: CatalogFacets;
  resultCount: number;
  onChange: (filters: CatalogFilters) => void;
  onReset: () => void;
}

export function CatalogFilterBar({ filters, facets, resultCount, onChange, onReset }: CatalogFilterBarProps) {
  const { t } = useTranslation();
  const { language, iconMode, setIconMode } = usePreferences();

  const [searchDraft, setSearchDraft] = useState(filters.search);
  const committedSearch = useRef(filters.search);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const filtersTriggerRef = useRef<HTMLButtonElement>(null);
  const vendorTriggerRef = useRef<HTMLButtonElement>(null);

  // URL 中的搜索词因后退、重置等外部操作变化时回填输入框；防抖提交自身不会覆盖仍在输入的内容。
  useEffect(() => {
    if (filters.search === committedSearch.current) {
      return;
    }

    committedSearch.current = filters.search;
    setSearchDraft(filters.search);
  }, [filters.search]);

  // 输入停顿后再写回筛选条件与地址栏，避免逐字检索和地址栏反复改写。
  useEffect(() => {
    if (searchDraft === committedSearch.current) {
      return;
    }

    const timer = setTimeout(() => {
      committedSearch.current = searchDraft;
      onChange({ ...filters, search: searchDraft });
    }, SEARCH_DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [searchDraft, filters, onChange]);

  const hasActiveFilters = hasActiveCatalogFilters(filters);
  const selectedFilterCount = filters.surfaces.length + filters.platforms.length + filters.sections.length;
  const hasVendor = filters.vendor !== '';

  const iconModeOptions: SegmentedOption<IconMode>[] = [
    { value: 'color', label: t('iconMode.color') },
    { value: 'adaptive', label: t('iconMode.adaptive') },
  ];

  const vendorOptions = [
    { value: 'all', label: t('home.vendorAll') },
    ...facets.vendors.map((vendor) => ({ value: vendor.id, label: vendor.name })),
  ];

  // 清除按钮随输入内容卸载，先把待提交的值置空再清空草稿，避免防抖回写旧搜索词。
  const clearSearch = () => {
    committedSearch.current = '';
    setSearchDraft('');
    onChange({ ...filters, search: '' });
    searchInputRef.current?.focus();
  };

  const toggleListValue = (key: 'surfaces' | 'platforms' | 'sections', value: string) => {
    const values = filters[key].includes(value)
      ? filters[key].filter((selected) => selected !== value)
      : [...filters[key], value];

    onChange({ ...filters, [key]: values });
  };

  // 清除按钮随选中状态卸载，先把焦点还给触发器，避免键盘操作后焦点落回页面根节点。
  const clearFilters = () => {
    onChange({ ...filters, surfaces: [], platforms: [], sections: [] });
    filtersTriggerRef.current?.focus();
  };

  const clearVendor = () => {
    onChange({ ...filters, vendor: '' });
    vendorTriggerRef.current?.focus();
  };

  return (
    <div className="sticky top-0 z-30 border-b border-neutral-200/80 bg-neutral-50 dark:border-neutral-800/80 dark:bg-neutral-950 sm:top-14 sm:z-10">
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center gap-2 px-4 py-2 sm:px-6">
        <div className="relative min-w-0 flex-1 basis-56 sm:max-w-xs">
          <label htmlFor="catalog-search" className="sr-only">
            {t('home.searchLabel')}
          </label>
          <Search
            className="pointer-events-none absolute top-1/2 start-2.5 size-3.5 -translate-y-1/2 text-neutral-400"
            aria-hidden="true"
          />
          <Input
            id="catalog-search"
            ref={searchInputRef}
            type="search"
            value={searchDraft}
            onChange={(event) => setSearchDraft(event.target.value)}
            placeholder={t('home.searchPlaceholder')}
            className={cn('h-8 ps-8 text-xs', searchDraft === '' ? 'pe-2' : 'pe-8')}
          />
          {searchDraft !== '' && (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={t('home.searchClear')}
              title={t('home.searchClear')}
              onClick={clearSearch}
              className="absolute top-1 end-1.5 text-muted-foreground"
            >
              <X className="size-4" aria-hidden="true" />
            </Button>
          )}
        </div>

        {/* 触发器本身是按钮，清除按钮不能嵌套在里面；放在同一容器内绝对定位到展开箭头处。 */}
        <div className="relative inline-flex">
          <DropdownMenu>
            <DropdownMenuTrigger
              ref={filtersTriggerRef}
              render={<Button variant="outline" size="sm" className="h-8 gap-1.5 px-2.5 text-xs font-medium" />}
            >
              <Filter className="size-3.5 text-muted-foreground" aria-hidden="true" />
              <span>{t('home.filtersLabel')}</span>
              <span
                className={cn(
                  'w-5 rounded-full text-center text-[10px] tabular-nums',
                  selectedFilterCount > 0 ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'
                )}
              >
                {selectedFilterCount}
              </span>
              <ChevronDown
                className={cn('size-3.5 text-muted-foreground', selectedFilterCount > 0 && 'invisible')}
                aria-hidden="true"
              />
            </DropdownMenuTrigger>

            <DropdownMenuContent align="start" className="max-h-80 w-64 overflow-y-auto">
              <DropdownMenuGroup>
                <DropdownMenuLabel className="text-[11px]">{t('home.surfacesLabel')}</DropdownMenuLabel>
                {KNOWN_SURFACES.map((surface) => (
                  <DropdownMenuCheckboxItem
                    key={surface}
                    checked={filters.surfaces.includes(surface)}
                    onCheckedChange={() => toggleListValue('surfaces', surface)}
                    className="text-xs"
                  >
                    {domainLabel(language, 'surface', surface)}
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuGroup>

              <DropdownMenuSeparator />

              <DropdownMenuGroup>
                <DropdownMenuLabel className="text-[11px]">{t('home.platformsLabel')}</DropdownMenuLabel>
                {KNOWN_PLATFORMS.map((platform) => (
                  <DropdownMenuCheckboxItem
                    key={platform}
                    checked={filters.platforms.includes(platform)}
                    onCheckedChange={() => toggleListValue('platforms', platform)}
                    className="text-xs"
                  >
                    {domainLabel(language, 'platform', platform)}
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuGroup>

              <DropdownMenuSeparator />

              <DropdownMenuGroup>
                <DropdownMenuLabel className="text-[11px]">{t('home.sectionsLabel')}</DropdownMenuLabel>
                {KNOWN_SECTIONS.map((section) => (
                  <DropdownMenuCheckboxItem
                    key={section}
                    checked={filters.sections.includes(section)}
                    onCheckedChange={() => toggleListValue('sections', section)}
                    className="text-xs"
                  >
                    {domainLabel(language, 'section', section)}
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuGroup>

              <DropdownMenuSeparator />

              <DropdownMenuItem disabled={selectedFilterCount === 0} onClick={clearFilters} className="text-xs">
                {t('home.filterClear')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {selectedFilterCount > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={t('home.filterClear')}
              title={t('home.filterClear')}
              onClick={clearFilters}
              className="absolute top-1 end-1.5 text-muted-foreground"
            >
              <X className="size-4" aria-hidden="true" />
            </Button>
          )}
        </div>

        <div className="relative inline-flex">
          <Select
            items={vendorOptions}
            value={filters.vendor === '' ? 'all' : filters.vendor}
            onValueChange={(vendor) => {
              if (vendor !== null) {
                onChange({ ...filters, vendor: vendor === 'all' ? '' : vendor });
              }
            }}
          >
            <SelectTrigger
              ref={vendorTriggerRef}
              hideIndicator={hasVendor}
              aria-label={t('home.vendorFilterLabel')}
              className="h-8 gap-1.5 border-neutral-200 bg-white text-xs dark:border-neutral-800 dark:bg-neutral-900"
            >
              <Building2 className="size-3.5 text-neutral-400" aria-hidden="true" />
              {/* 所有选项叠在同一个网格单元里，触发器宽度取最长标签；切换厂商时宽度不变。 */}
              <span className="grid text-start">
                {vendorOptions.map((vendor) => (
                  <span key={vendor.value} aria-hidden="true" className="invisible col-start-1 row-start-1">
                    {vendor.label}
                  </span>
                ))}
                <SelectValue className="col-start-1 row-start-1" />
              </span>
            </SelectTrigger>
            <SelectContent alignItemWithTrigger={false} className="max-h-72 w-auto min-w-[var(--anchor-width)]">
              {vendorOptions.map((vendor) => (
                <SelectItem key={vendor.value} value={vendor.value} className="text-xs">
                  {vendor.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {hasVendor && (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={t('home.vendorAll')}
              title={t('home.vendorAll')}
              onClick={clearVendor}
              className="absolute top-1 end-1.5 text-muted-foreground"
            >
              <X className="size-4" aria-hidden="true" />
            </Button>
          )}
        </div>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onReset}
          disabled={!hasActiveFilters}
          className="h-8 px-2.5 text-xs"
        >
          <RotateCcw className="size-3.5" aria-hidden="true" />
          {t('home.resetFilters')}
        </Button>

        {/* 结果计数跟随筛选条件变化；放在筛选区让列表滚动时也保持可见。 */}
        <span className="text-[11px] text-neutral-400 tabular-nums dark:text-neutral-500" aria-live="polite">
          {t('home.activeAgents', { count: resultCount })}
        </span>

        <div className="ms-auto flex flex-wrap items-center gap-2">
          <SegmentedControl
            groupLabel={t('iconMode.groupLabel')}
            value={iconMode}
            options={iconModeOptions}
            onChange={setIconMode}
          />
        </div>
      </div>
    </div>
  );
}
