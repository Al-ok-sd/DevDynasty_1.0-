import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import FormAlert from '../auth/FormAlert.jsx';
import IconButton from '../admin/IconButton.jsx';
import { Button, Input, Modal, Select } from '../ui/index.js';
import { useAcademic } from '../../context/AcademicContext.jsx';
import { useApp } from '../../context/AppContext.jsx';
import { validateSemester } from '../../utils/academicOps.js';

const STATUS_OPTS = [{ value: 'upcoming', label: 'Upcoming' }, { value: 'active', label: 'Active' }, { value: 'completed', label: 'Completed' }, { value: 'inactive', label: 'Inactive' }];

function Form({ mode, semester, onClose }) {
  const { store, actions } = useAcademic();
  const { addToast } = useApp();
  const [f, setF] = useState(() => semester ? { name: semester.name, academicYear: semester.academicYear, startDate: semester.startDate, endDate: semester.endDate, status: semester.status, holidays: semester.holidays }
    : { name: '', academicYear: '', startDate: '', endDate: '', status: 'upcoming', holidays: [] });
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState('');
  const [saving, setSaving] = useState(false);
  const errors = validateSemester(f, store, semester?.id);
  const fe = {};
  errors.forEach((e) => { if (!fe[e.field]) fe[e.field] = e.message; });
  const show = (k) => (submitted ? fe[k] : undefined);
  const set = (k) => (e) => { setServerError(''); setF((s) => ({ ...s, [k]: e.target.value })); };
  const setHoliday = (i, k, v) => setF((s) => ({ ...s, holidays: s.holidays.map((h, j) => (j === i ? { ...h, [k]: v } : h)) }));

  const submit = async (e) => {
    e.preventDefault();
    setSubmitted(true);
    if (errors.length) return;
    setSaving(true);
    try {
      const res = mode === 'add' ? await actions.createSemester(f) : await actions.updateSemester({ id: semester.id, input: f });
      if (!res.ok) return setServerError(res.error);
      addToast({ title: mode === 'add' ? 'Semester created' : 'Semester updated', message: `${f.name} was saved.`, tone: 'success' });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <h2 className="text-xl sm:text-2xl">{mode === 'add' ? 'NEW SEMESTER' : `EDIT ${semester.name.toUpperCase()}`}</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Semester name" placeholder="Fall 2026" value={f.name} onChange={set('name')} error={show('name')} />
        <Input label="Academic year" placeholder="2026-2027" value={f.academicYear} onChange={set('academicYear')} error={show('academicYear')} />
        <Input label="Start date" type="date" value={f.startDate} onChange={set('startDate')} error={show('startDate')} />
        <Input label="End date" type="date" value={f.endDate} onChange={set('endDate')} error={show('endDate')} />
        <Select label="Status" options={STATUS_OPTS} value={f.status} onChange={set('status')} error={show('status')} />
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between"><span className="hud-label">Holidays (no classes)</span>
          <Button type="button" size="sm" variant="secondary" icon={Plus} onClick={() => setF((s) => ({ ...s, holidays: [...s.holidays, { date: '', name: '' }] }))}>Add holiday</Button>
        </div>
        {f.holidays.length ? (
          <ul className="space-y-3">
            {f.holidays.map((h, i) => (
              <li key={i} className="flex items-end gap-3">
                <Input className="w-44" label={i === 0 ? 'Date' : undefined} aria-label={`Holiday ${i + 1} date`} type="date" value={h.date} onChange={(e) => setHoliday(i, 'date', e.target.value)} />
                <Input className="flex-1" label={i === 0 ? 'Name' : undefined} aria-label={`Holiday ${i + 1} name`} placeholder="Mid-semester break" value={h.name} onChange={(e) => setHoliday(i, 'name', e.target.value)} />
                <IconButton icon={Trash2} label={`Remove holiday ${i + 1}`} tone="danger" onClick={() => setF((s) => ({ ...s, holidays: s.holidays.filter((_, j) => j !== i) }))} />
              </li>
            ))}
          </ul>
        ) : <p className="text-xs">No holidays added.</p>}
        {show('holidays') && <p className="mt-2 text-xs text-crimson">{fe.holidays}</p>}
      </div>
      <p className="text-xs">Saving regenerates untouched upcoming classes (holidays are skipped). Past, cancelled and individually changed classes are preserved.</p>

      <FormAlert>{serverError}</FormAlert>
      <div className="flex flex-col gap-3 sm:flex-row-reverse">
        <Button type="submit" className="flex-1" disabled={saving}>{saving ? 'SAVING...' : mode === 'add' ? 'CREATE SEMESTER' : 'SAVE CHANGES'}</Button>
        <Button type="button" variant="secondary" className="flex-1" onClick={onClose} disabled={saving}>CANCEL</Button>
      </div>
    </form>
  );
}

export default function SemesterFormModal({ open, onClose, ...rest }) {
  return (
    <Modal open={open} onClose={onClose} label="Semester form" width="max-w-2xl">
      <Form key={`${rest.mode}-${rest.semester?.id ?? 'new'}-${open}`} onClose={onClose} {...rest} />
    </Modal>
  );
}
