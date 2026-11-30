import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowDown, ArrowUp, Eye, EyeOff, FileDown, FileSpreadsheet, FileUp, Pencil, Percent, Plus, Search, Tags, Trash2 } from 'lucide-react';
import { del, get, patch, post, qs, upload } from '../shared/api';
import type { Category, Paged, Product } from '../shared/types';
import { Badge, Button, Card, ConfirmModal, Empty, ErrorState, Field, Modal, Pager, Segmented, Switch, Tabs, clsx, useToast } from '../shared/ui';
import { ProductThumb } from '../shared/orderParts';
import { ProductForm } from '../shared/ProductForm';
import { OrdersListSkeleton } from '../shared/staffParts';
import { CATEGORY_ICONS, CategoryIcon } from '../shared/icons';
import { money, nameOf, qty, unitLabel } from '../shared/format';
import { AdminPage, TableWrap, useAdminEnv, useIsMobile } from './common';

type ImportResult = {
  kind?: 'template' | 'purchase' | 'inventory';
  created: number;
  updated: number;
  unchanged: number;
  categoriesCreated: string[];
  errors: { row: number; message: string }[];
  rowsApplied?: number;
  rowsSkipped?: number;
  priceChanged?: number;
  newProducts?: { name: string; category: string }[];
};

/** Excel fayldan mahsulotlarni qo'shish/yangilash */
function ExcelImportModal({ open, onClose, onDownload }: { open: boolean; onClose: () => void; onDownload: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  useEffect(() => {
    if (open) {
      setFile(null);
      setResult(null);
    }
  }, [open]);
  const submit = async () => {
    if (!file) return;
    setBusy(true);
    try {
      const r = await upload<ImportResult>('/admin/products/import', file);
      setResult(r);
      await qc.invalidateQueries({ queryKey: ['manage-products'] });
      await qc.invalidateQueries({ queryKey: ['manage-categories'] });
      if (!r.errors.length) toast.success(t('admin.importDone', { created: r.created, updated: r.updated }));
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('admin.excelImport')}
      footer={
        <div className="pb-2">
          {result ? (
            <Button block variant="secondary" onClick={onClose}>{t('common.close')}</Button>
          ) : (
            <Button block icon={FileUp} loading={busy} disabled={!file} onClick={submit}>{t('admin.importStart')}</Button>
          )}
        </div>
      }
    >
      {result ? (
        <div className="space-y-3">
          {result.kind === 'purchase' && <p className="text-[14px] font-bold">{t('admin.importPurchaseTitle')}</p>}
          {result.kind === 'inventory' && <p className="text-[14px] font-bold">{t('admin.importInventoryTitle')}</p>}
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-success-soft p-3">
              <div className="text-[22px] font-extrabold text-success">{result.created}</div>
              <div className="text-[12px] font-semibold text-muted">{t('admin.importCreated')}</div>
            </div>
            <div className="rounded-xl bg-primary-soft p-3">
              <div className="text-[22px] font-extrabold text-primary">{result.updated}</div>
              <div className="text-[12px] font-semibold text-muted">{t('admin.importUpdated')}</div>
            </div>
            <div className={clsx('rounded-xl p-3', result.errors.length ? 'bg-danger-soft' : 'bg-surface')}>
              <div className={clsx('text-[22px] font-extrabold', result.errors.length ? 'text-danger' : 'text-muted')}>{result.errors.length}</div>
              <div className="text-[12px] font-semibold text-muted">{t('admin.importErrors')}</div>
            </div>
          </div>
          {(result.kind === 'purchase' || result.kind === 'inventory') && (
            <ul className="space-y-0.5 text-[13px] text-muted">
              <li>{t(result.kind === 'inventory' ? 'admin.importStockApplied' : 'admin.importRowsApplied', { count: result.rowsApplied ?? 0 })}</li>
              {!!result.priceChanged && <li>{t('admin.importPriceChanged', { count: result.priceChanged })}</li>}
              {!!result.rowsSkipped && <li className="font-semibold text-ink">{t('admin.importRowsSkipped', { count: result.rowsSkipped })}</li>}
            </ul>
          )}
          {!!result.newProducts?.length && (
            <div>
              <div className="mb-1 text-[13px] font-semibold text-muted">{t('admin.importNewProducts')}</div>
              <div className="max-h-48 space-y-0.5 overflow-y-auto rounded-xl border border-line p-2 text-[13px]">
                {result.newProducts.map((p, i) => (
                  <div key={i} className="flex justify-between gap-2">
                    <span className="truncate">{p.name}</span>
                    <span className="shrink-0 text-muted">{p.category}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          {result.categoriesCreated.length > 0 && (
            <p className="text-[13px] text-muted">
              {t('admin.importNewCats')}: <b className="text-ink">{result.categoriesCreated.join(', ')}</b>
            </p>
          )}
          {result.errors.length > 0 && (
            <div className="max-h-60 space-y-1 overflow-y-auto rounded-xl border border-line p-2 text-[13px]">
              {result.errors.map((e) => (
                <div key={e.row} className="flex gap-2">
                  <span className="shrink-0 font-bold text-danger">{t('admin.importRow', { row: e.row })}</span>
                  <span>{e.message}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <ol className="list-decimal space-y-1 pl-5 text-[13px] text-muted">
            <li>
              {t('admin.importStep1')}{' '}
              <button type="button" className="font-bold text-primary underline" onClick={onDownload}>{t('admin.excelDownload')}</button>
            </li>
            <li>{t('admin.importStep2')}</li>
            <li>{t('admin.importStep3')}</li>
          </ol>
          <p className="rounded-xl bg-primary-soft p-2.5 text-[13px] text-ink">{t('admin.importStepPurchase')}</p>
          <input ref={fileRef} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="hidden" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex w-full flex-col items-center gap-1.5 rounded-2xl border-2 border-dashed border-line px-4 py-6 text-center transition hover:border-primary"
          >
            <FileSpreadsheet className="h-8 w-8 text-primary" />
            <span className="text-[14px] font-bold">{file ? file.name : t('admin.importPick')}</span>
            <span className="text-[12px] text-muted">.xlsx</span>
          </button>
        </div>
      )}
    </Modal>
  );
}

function BulkPriceModal({ open, onClose, ids, categories }: { open: boolean; onClose: () => void; ids: number[]; categories: Category[] }) {
  const { t } = useTranslation();
  const toast = useToast();
  const qc = useQueryClient();
  const [target, setTarget] = useState<'selected' | 'category'>(ids.length ? 'selected' : 'category');
  const [categoryId, setCategoryId] = useState('');
  const [mode, setMode] = useState<'percent' | 'fixed' | 'set'>('percent');
  const [value, setValue] = useState('');
  const [keepOld, setKeepOld] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) {
      setTarget(ids.length ? 'selected' : 'category');
      setCategoryId(categories[0] ? String(categories[0].id) : '');
      setValue('');
    }
  }, [open]);
  const submit = async () => {
    setBusy(true);
    try {
      const r = await post<{ updated: number }>('/admin/products/bulk-price', {
        ...(target === 'selected' ? { productIds: ids } : { categoryId: Number(categoryId) }),
        mode,
        value: Number(value.replace(',', '.')),
        keepOldPrice: keepOld,
      });
      toast.success(t('admin.bulkDone', { count: r.updated }));
      await qc.invalidateQueries({ queryKey: ['manage-products'] });
      onClose();
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('admin.bulkPrice')}
      footer={
        <div className="pb-2">
          <Button block loading={busy} disabled={!value || (target === 'category' && !categoryId) || (target === 'selected' && !ids.length)} onClick={submit}>
            {t('admin.bulkApply')}
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        <Segmented
          value={target}
          onChange={setTarget}
          items={[
            { value: 'selected', label: t('admin.selected', { count: ids.length }) },
            { value: 'category', label: t('admin.applyToCategory') },
          ]}
        />
        {target === 'category' && (
          <select className="input" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{nameOf(c)}</option>
            ))}
          </select>
        )}
        <Field label={t('admin.bulkMode')}>
          <select className="input" value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}>
            <option value="percent">{t('admin.bulkPercent')}</option>
            <option value="fixed">{t('admin.bulkFixed')}</option>
            <option value="set">{t('admin.bulkSet')}</option>
          </select>
        </Field>
        <Field label={t('admin.bulkValue')} hint={mode === 'percent' ? '+10 / -15' : undefined}>
          <input className="input" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value.replace(/[^\d.,-]/g, ''))} />
        </Field>
        <Switch checked={keepOld} onChange={setKeepOld} label={t('admin.bulkKeepOld')} />
      </div>
    </Modal>
  );
}

export function ProductsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const qc = useQueryClient();
  const mobile = useIsMobile();
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [status, setStatus] = useState('all');
  const [categoryId, setCategoryId] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<number[]>([]);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [toDelete, setToDelete] = useState<Product | null>(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [excelBusy, setExcelBusy] = useState(false);
  const { isWeb } = useAdminEnv();
  useEffect(() => {
    const h = setTimeout(() => {
      setDebounced(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(h);
  }, [search]);
  const cats = useQuery({ queryKey: ['manage-categories'], queryFn: () => get<Category[]>('/manage/categories') });
  const q = useQuery({
    queryKey: ['manage-products', debounced, status, categoryId, page, 'admin'],
    queryFn: () => get<Paged<Product>>(`/manage/products${qs({ q: debounced, status, categoryId, page, limit: 50 })}`),
  });

  const toggleActive = async (p: Product) => {
    try {
      await post(`/manage/products/${p.id}/active`, { isActive: !p.isActive });
      await qc.invalidateQueries({ queryKey: ['manage-products'] });
    } catch (e) {
      toast.error(e);
    }
  };
  const remove = async () => {
    if (!toDelete) return;
    try {
      await del(`/manage/products/${toDelete.id}`);
      toast.success(t('admin.deletedCount', { count: 1 }));
      setSelected((s) => s.filter((x) => x !== toDelete.id));
      setToDelete(null);
      await qc.invalidateQueries({ queryKey: ['manage-products'] });
    } catch (e) {
      toast.error(e);
    }
  };
  const removeSelected = async () => {
    try {
      const r = await post<{ deleted: number }>('/manage/products/bulk-delete', { ids: selected });
      toast.success(t('admin.deletedCount', { count: r.deleted }));
      setSelected([]);
      setBulkDeleteOpen(false);
      await qc.invalidateQueries({ queryKey: ['manage-products'] });
    } catch (e) {
      toast.error(e);
    }
  };
  const move = async (index: number, dir: -1 | 1) => {
    const items = q.data?.items;
    if (!items) return;
    const j = index + dir;
    if (j < 0 || j >= items.length) return;
    const ids = items.map((p) => p.id);
    [ids[index], ids[j]] = [ids[j], ids[index]];
    try {
      await post('/admin/products/reorder', { ids });
      await qc.invalidateQueries({ queryKey: ['manage-products'] });
    } catch (e) {
      toast.error(e);
    }
  };
  const allSel = !!q.data?.items.length && q.data.items.every((p) => selected.includes(p.id));

  // Bir tugma: barcha mahsulotlar Excel fayl bo'lib yuklanadi (web) yoki botga yuboriladi (mini app)
  const downloadExcel = async () => {
    if (isWeb) {
      const a = document.createElement('a');
      a.href = '/api/admin/products/excel';
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      a.remove();
      return;
    }
    setExcelBusy(true);
    try {
      await post('/admin/products/excel/send');
      toast.success(t('admin.sentToChat'));
    } catch (e) {
      toast.error(e);
    } finally {
      setExcelBusy(false);
    }
  };

  return (
    <AdminPage
      title={t('admin.products')}
      root
      actions={
        <>
          <Button size="sm" variant="secondary" icon={FileDown} loading={excelBusy} onClick={downloadExcel} title={t('admin.excelDownload')}>
            {mobile ? '' : t('admin.excelDownload')}
          </Button>
          <Button size="sm" variant="secondary" icon={FileUp} onClick={() => setImportOpen(true)} title={t('admin.excelImport')}>
            {mobile ? '' : t('admin.excelImport')}
          </Button>
          <Button size="sm" variant="secondary" icon={Percent} onClick={() => setBulkOpen(true)}>
            {mobile ? '' : t('admin.bulkPrice')}
          </Button>
          <Button size="sm" icon={Plus} onClick={() => navigate('/products/new')}>
            {t('common.add')}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input className="input h-10 pl-9" placeholder={t('shop.searchPlaceholder')} value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <select className="input h-10 w-auto py-1" value={categoryId} onChange={(e) => { setCategoryId(e.target.value); setPage(1); }}>
            <option value="">{t('common.all')}</option>
            {cats.data?.map((c) => (
              <option key={c.id} value={c.id}>{nameOf(c)}</option>
            ))}
          </select>
          <Button size="sm" variant="outline" icon={Tags} onClick={() => navigate('/categories')}>{t('admin.categories')}</Button>
        </div>
        <Tabs
          value={status}
          onChange={(v) => { setStatus(v); setPage(1); }}
          items={[
            { value: 'all', label: t('common.all') },
            { value: 'active', label: t('common.active') },
            { value: 'inactive', label: t('common.inactive') },
            { value: 'low', label: t('nav.low') },
            { value: 'out', label: t('product.outOfStock') },
          ]}
        />
        {selected.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-danger-soft px-3 py-2">
            <span className="text-[13px] font-bold">{t('admin.selected', { count: selected.length })}</span>
            {mobile && q.data && (
              <button className="text-[13px] font-semibold text-primary underline" onClick={() => setSelected(allSel ? [] : q.data!.items.map((p) => p.id))}>
                {allSel ? t('common.cancel') : t('common.all')}
              </button>
            )}
            <div className="ml-auto flex gap-2">
              <Button size="sm" variant="ghost" onClick={() => setSelected([])}>{t('common.cancel')}</Button>
              <Button size="sm" variant="danger" icon={Trash2} onClick={() => setBulkDeleteOpen(true)}>{t('common.delete')}</Button>
            </div>
          </div>
        )}
        {q.isLoading && <OrdersListSkeleton />}
        {q.error && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
        {q.data?.items.length === 0 && <Empty icon={Search} title={t('shop.noProducts')} />}
        {q.data && q.data.items.length > 0 && (
          mobile ? (
            <div className="space-y-2">
              {q.data.items.map((p) => (
                <Card key={p.id} className="flex items-center gap-3 p-2.5">
                  <input type="checkbox" className="h-4 w-4 accent-primary" checked={selected.includes(p.id)} onChange={(e) => setSelected((s) => (e.target.checked ? [...s, p.id] : s.filter((x) => x !== p.id)))} />
                  <ProductThumb url={p.image?.thumbUrl} className="h-12 w-12 rounded-xl" />
                  <button className="min-w-0 flex-1 text-left" onClick={() => navigate(`/products/${p.id}`)}>
                    <div className="truncate text-[14px] font-semibold">{nameOf(p)}</div>
                    <div className="text-[12px] text-muted">
                      {money(p.price)} · <span className={p.isLow ? 'font-bold text-danger' : ''}>{qty(p.stock)} {unitLabel(p.unit)}</span>
                    </div>
                  </button>
                  <button onClick={() => toggleActive(p)} className="p-1.5 text-muted" aria-label="toggle">
                    {p.isActive ? <Eye className="h-5 w-5 text-success" /> : <EyeOff className="h-5 w-5" />}
                  </button>
                  <button onClick={() => setToDelete(p)} className="p-1.5 text-danger" aria-label={t('common.delete')}>
                    <Trash2 className="h-5 w-5" />
                  </button>
                </Card>
              ))}
            </div>
          ) : (
            <TableWrap>
              <table className="tbl">
                <thead>
                  <tr>
                    <th>
                      <input type="checkbox" className="h-4 w-4 accent-primary" checked={allSel} onChange={(e) => setSelected(e.target.checked ? q.data!.items.map((p) => p.id) : [])} />
                    </th>
                    <th></th>
                    <th>{t('common.name')}</th>
                    <th>{t('pf.category')}</th>
                    <th className="text-right">{t('pf.price')}</th>
                    <th className="text-right">{t('staff.currentStock')}</th>
                    <th>{t('common.status')}</th>
                    <th className="text-right">{t('common.actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {q.data.items.map((p, i) => (
                    <tr key={p.id}>
                      <td>
                        <input type="checkbox" className="h-4 w-4 accent-primary" checked={selected.includes(p.id)} onChange={(e) => setSelected((s) => (e.target.checked ? [...s, p.id] : s.filter((x) => x !== p.id)))} />
                      </td>
                      <td><ProductThumb url={p.image?.thumbUrl} className="h-10 w-10 rounded-lg" /></td>
                      <td>
                        <button className="text-left font-semibold hover:text-primary" onClick={() => navigate(`/products/${p.id}`)}>{nameOf(p)}</button>
                        <div className="text-[12px] text-muted">{p.nameRu}</div>
                      </td>
                      <td className="text-muted">{nameOf(p.category)}</td>
                      <td className="whitespace-nowrap text-right">
                        <div className="font-bold">{money(p.price)}</div>
                        {p.oldPrice && <div className="text-[12px] text-muted line-through">{money(p.oldPrice)}</div>}
                      </td>
                      <td className={clsx('whitespace-nowrap text-right font-bold', p.isLow && 'text-danger')}>
                        {qty(p.stock)} {unitLabel(p.unit)}
                      </td>
                      <td>{p.isActive ? <Badge tone="success">{t('common.active')}</Badge> : <Badge tone="muted">{t('common.inactive')}</Badge>}</td>
                      <td>
                        <div className="flex justify-end gap-0.5">
                          {!categoryId ? null : (
                            <>
                              <button className="rounded-lg p-1.5 text-muted hover:bg-surface disabled:opacity-30" disabled={i === 0} onClick={() => move(i, -1)} title={t('admin.moveUp')}><ArrowUp className="h-4 w-4" /></button>
                              <button className="rounded-lg p-1.5 text-muted hover:bg-surface disabled:opacity-30" disabled={i === q.data!.items.length - 1} onClick={() => move(i, 1)} title={t('admin.moveDown')}><ArrowDown className="h-4 w-4" /></button>
                            </>
                          )}
                          <button className="rounded-lg p-1.5 text-muted hover:bg-surface" onClick={() => toggleActive(p)} title={p.isActive ? t('common.inactive') : t('common.active')}>
                            {p.isActive ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                          <button className="rounded-lg p-1.5 text-primary hover:bg-surface" onClick={() => navigate(`/products/${p.id}`)} title={t('common.edit')}><Pencil className="h-4 w-4" /></button>
                          <button className="rounded-lg p-1.5 text-danger hover:bg-danger-soft" onClick={() => setToDelete(p)} title={t('common.delete')}><Trash2 className="h-4 w-4" /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          )
        )}
        {q.data && <Pager page={page} pages={q.data.pages} onChange={setPage} />}
      </div>
      <BulkPriceModal open={bulkOpen} onClose={() => setBulkOpen(false)} ids={selected} categories={cats.data || []} />
      <ExcelImportModal open={importOpen} onClose={() => setImportOpen(false)} onDownload={downloadExcel} />
      <ConfirmModal
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        onConfirm={remove}
        danger
        title={`${t('common.delete')}: ${toDelete ? nameOf(toDelete) : ''}`}
        text={t('admin.deleteProductHint')}
      />
      <ConfirmModal
        open={bulkDeleteOpen}
        onClose={() => setBulkDeleteOpen(false)}
        onConfirm={removeSelected}
        danger
        title={t('admin.deleteSelectedTitle', { count: selected.length })}
        text={t('admin.deleteProductHint')}
      />
    </AdminPage>
  );
}

export function ProductEditPage() {
  const { id } = useParams();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const isNew = !id || id === 'new';
  return (
    <AdminPage title={isNew ? t('pf.newTitle') : t('pf.editTitle')}>
      <div className="mx-auto max-w-3xl">
        <ProductForm productId={isNew ? undefined : Number(id)} onSaved={() => navigate('/products')} onCancel={() => navigate(-1)} />
      </div>
    </AdminPage>
  );
}

