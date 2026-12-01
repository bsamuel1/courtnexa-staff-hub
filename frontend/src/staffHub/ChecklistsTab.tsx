import React from 'react';
import { Plus, ListChecks, Archive, Pencil, X, ArrowUp, ArrowDown } from 'lucide-react';
import { useStaffHub } from './data/StaffHubContext';
import type { ChecklistTemplate, ChecklistTemplateItem, Department } from './data/types';
import { CenterModalShell, CloseBtn, Field, Select, TextInput } from './shared/ui';
import { nextId } from './data/helpers';

const DEPARTMENTS: Array<Department | 'All departments'> = ['All departments', 'Member Services', 'Racquet Sports', 'Facility Operations'];

const ChecklistsTab: React.FC = () => {
  const { checklistTemplates, checklistInstances, deleteChecklistTemplate } = useStaffHub();
  const [editing, setEditing] = React.useState<ChecklistTemplate | 'new' | null>(null);

  const usageCount = (templateId: string) => checklistInstances.filter((i) => i.templateId === templateId).length;

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
        <div>
          <h2 className="font-display font-black text-2xl tracking-tight text-charcoal">Shift Checklists</h2>
          <p className="text-sm text-slate-500 mt-1">Reusable checklist templates. Attach one to any shift from Scheduling.</p>
        </div>
        <button
          onClick={() => setEditing('new')}
          className="inline-flex items-center gap-2 h-11 px-5 rounded-full bg-gradient-to-r from-[#2DD4BF] to-[#0D9488] text-white font-bold text-sm shadow-sm hover:opacity-95"
        >
          <Plus className="w-4 h-4" />
          New template
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {checklistTemplates.map((tpl) => (
          <div key={tpl.id} className="rounded-3xl bg-white border border-slate-100 shadow-sm p-5">
            <div className="flex items-start justify-between gap-3 mb-2">
              <div className="w-10 h-10 rounded-xl bg-[#0D9488]/10 text-[#0D9488] flex items-center justify-center flex-shrink-0">
                <ListChecks className="w-5 h-5" />
              </div>
              <div className="flex items-center gap-1">
                <button aria-label={`Edit ${tpl.name}`} title="Edit template" onClick={() => setEditing(tpl)} className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center">
                  <Pencil className="w-3.5 h-3.5 text-slate-500" />
                </button>
                <button aria-label={`Archive ${tpl.name}`} title="Archive template" onClick={() => deleteChecklistTemplate(tpl.id)} className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center">
                  <Archive className="w-3.5 h-3.5 text-slate-500" />
                </button>
              </div>
            </div>
            <div className="font-display font-black text-lg text-charcoal">{tpl.name}</div>
            <div className="text-xs text-slate-500 mt-0.5 mb-3">{tpl.description}</div>
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600">{tpl.department}</span>
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600">{tpl.items.length} items</span>
              {usageCount(tpl.id) > 0 && (
                <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#0D9488]/10 text-[#0D9488]">
                  {usageCount(tpl.id)} shift{usageCount(tpl.id) === 1 ? '' : 's'} this week
                </span>
              )}
            </div>
            <ul className="space-y-1.5">
              {tpl.items.slice(0, 4).map((i) => (
                <li key={i.id} className="text-xs text-slate-600 flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-300" /> {i.label}
                </li>
              ))}
              {tpl.items.length > 4 && <li className="text-xs text-slate-400">+{tpl.items.length - 4} more</li>}
            </ul>
          </div>
        ))}
        {!checklistTemplates.length && <p className="text-sm text-slate-500">No checklist templates yet.</p>}
      </div>

      {editing && <TemplateEditorModal template={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
};

const TemplateEditorModal: React.FC<{ template: ChecklistTemplate | null; onClose: () => void }> = ({ template, onClose }) => {
  const { addChecklistTemplate, updateChecklistTemplate } = useStaffHub();
  const [name, setName] = React.useState(template?.name ?? '');
  const [description, setDescription] = React.useState(template?.description ?? '');
  const [department, setDepartment] = React.useState<Department | 'All departments'>(template?.department ?? 'All departments');
  const [items, setItems] = React.useState<ChecklistTemplateItem[]>(template?.items ?? [{ id: nextId('i'), label: '' }]);

  const updateItem = (id: string, label: string) => setItems((prev) => prev.map((i) => (i.id === id ? { ...i, label } : i)));
  const removeItem = (id: string) => setItems((prev) => prev.filter((i) => i.id !== id));
  const addItem = () => setItems((prev) => [...prev, { id: nextId('i'), label: '' }]);
  function moveItem(index: number, offset: number) {
    setItems(previous => {
      const reordered = [...previous];
      const [item] = reordered.splice(index, 1);
      reordered.splice(index + offset, 0, item);
      return reordered;
    });
  }

  const canSave = name.trim().length > 1 && items.some((i) => i.label.trim());

  const save = async () => {
    const cleanItems = items.filter((i) => i.label.trim());
    const data = { name, description, department, items: cleanItems };
    const saved = template ? await updateChecklistTemplate(template.id, data) : await addChecklistTemplate(data);
    if (saved) onClose();
  };

  return (
    <CenterModalShell onClose={onClose} widthClass="max-w-lg" ariaLabel="Checklist template">
      <div className="flex items-start justify-between mb-6">
        <h3 className="font-display font-black text-3xl tracking-tight text-charcoal">{template ? 'Edit template' : 'New template'}</h3>
        <CloseBtn onClick={onClose} />
      </div>
      <div className="space-y-4">
        <Field label="Name">
          <TextInput value={name} onChange={setName} placeholder="Open front desk" />
        </Field>
        <Field label="Description">
          <TextInput value={description} onChange={setDescription} placeholder="What is this for?" />
        </Field>
        <Field label="Department">
          <Select value={department} onChange={(v) => setDepartment(v as Department | 'All departments')}>
            {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
          </Select>
        </Field>
        <Field label="Checklist items">
          <div className="space-y-2">
            {items.map((i, index) => (
              <div key={i.id} className="flex items-center gap-2">
                <div className="flex shrink-0 flex-col">
                  <button disabled={index === 0} onClick={() => moveItem(index, -1)} aria-label={`Move item ${index + 1} up`} className="px-1 text-slate-600 disabled:opacity-20"><ArrowUp size={15} /></button>
                  <button disabled={index === items.length - 1} onClick={() => moveItem(index, 1)} aria-label={`Move item ${index + 1} down`} className="px-1 text-slate-600 disabled:opacity-20"><ArrowDown size={15} /></button>
                </div>
                <input aria-label={`Checklist item ${index + 1}`} value={i.label} onChange={e => updateItem(i.id, e.target.value)} placeholder="Checklist item"
                  className="w-full min-w-0 h-11 px-3 rounded-2xl bg-white border border-slate-200 text-sm text-charcoal" />
                <button aria-label={`Remove item ${index + 1}`} onClick={() => removeItem(i.id)} className="w-9 h-9 rounded-full hover:bg-red-50 flex items-center justify-center flex-shrink-0">
                  <X className="w-4 h-4 text-red-400" />
                </button>
              </div>
            ))}
            <button onClick={addItem} className="inline-flex items-center gap-1.5 text-sm font-bold text-[#0D9488] hover:underline">
              <Plus className="w-4 h-4" /> Add item
            </button>
          </div>
        </Field>
      </div>
      <div className="mt-6 flex items-center justify-end gap-3">
        <button onClick={onClose} className="h-11 px-5 rounded-full text-charcoal font-bold text-sm hover:bg-slate-100">Cancel</button>
        <button
          disabled={!canSave}
          onClick={save}
          className={`h-11 px-6 rounded-full font-bold text-sm shadow-sm ${canSave ? 'bg-gradient-to-r from-[#2DD4BF] to-[#0D9488] text-white hover:opacity-95' : 'bg-slate-200 text-slate-400 cursor-not-allowed'}`}
        >
          Save template
        </button>
      </div>
    </CenterModalShell>
  );
};

export default ChecklistsTab;
