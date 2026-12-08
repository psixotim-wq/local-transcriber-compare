import { useEffect, useRef, useState } from 'react';
import { loadComparison, models, saveComparison, type Comparison, type ModelId } from './comparison';
import { transcribe } from './transcription';

export function ComparisonPanel({ id, audio, disabled }: { id: string; audio: Blob; disabled: boolean }) {
  const [data, setData] = useState<Comparison>({ results: {} });
  const [ready, setReady] = useState(false);
  const [enabled, setEnabled] = useState<ModelId[]>(['Xenova/whisper-small', 'gigaam-v3-ctc']);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const abortRef = useRef<AbortController | null>(null);
  useEffect(() => {
    let active = true;
    setReady(false); setData({ results: {} }); setError(''); setStatus('');
    loadComparison(id).then(value => { if (active) { setData(value ?? { results: {} }); setReady(true); } }).catch(e => { if (active) setError(String(e)); });
    return () => { active = false; abortRef.current?.abort(); };
  }, [id]);
  const run = async () => {
    if (busy || !ready || !audio.size) return;
    if (Object.keys(data.results).length && !window.confirm('Перезапустить выбранные модели? Успешные новые результаты заменят предыдущие.')) return;
    const controller = new AbortController(); abortRef.current = controller; setBusy(true); setError('');
    let current = data; let failures = 0;
    try {
      for (const model of models.filter(m => enabled.includes(m.id))) {
        setStatus(`Загрузка или распознавание: ${model.label}…`);
        try {
          const result = await transcribe(audio, { model: model.id, signal: controller.signal, onProgress: p => setStatus(p.phase === 'loading' ? `Загрузка: ${model.label}…` : `${model.label}: ${Math.round(p.progress * 100)}%`) });
          const next = { ...current, results: { ...current.results, [model.id]: result } };
          await saveComparison(id, next); current = next; setData(current);
        } catch (e) {
          if (controller.signal.aborted) throw e;
          failures++;
          setError(previous => `${previous}${previous ? ' ' : ''}${model.label}: ${String(e)}`);
        }
      }
      setStatus(failures ? 'Сравнение завершено с ошибками; сохранены только успешные результаты.' : 'Сравнение завершено. Результаты сохранены отдельно от рабочего текста.');
    } catch (e) { setStatus(controller.signal.aborted ? 'Сравнение отменено. Уже сохранённые результаты сохранены.' : String(e)); }
    finally { abortRef.current = null; setBusy(false); }
  };
  const choose = async (model: ModelId) => {
    const next = { ...data, selected: model };
    try { await saveComparison(id, next); setData(next); setError(''); } catch (e) { setError(`Не удалось сохранить выбор: ${String(e)}`); }
  };
  return <section className="capture" aria-label="Сравнение моделей"><div><h2>Сравнение моделей</h2><p className="muted">Одна запись, отдельные результаты. Выбор не меняет основной текст. Модели загружаются из сети и могут занимать много места и памяти. GigaAM v3: около 225 МБ с Hugging Face; браузер может сохранить веса в кэше.</p>
    <fieldset disabled={busy || disabled}><legend>Модели для запуска</legend>{models.map(m => <label key={m.id} style={{ marginRight: 16 }}><input type="checkbox" checked={enabled.includes(m.id)} onChange={e => setEnabled(e.target.checked ? [...enabled, m.id] : enabled.filter(id => id !== m.id))}/>{m.label}</label>)}</fieldset>
    <div className="actions"><button className="secondary" disabled={disabled || busy || !ready || !audio.size || !enabled.length} onClick={() => void run()}>Запустить выбранные модели</button>{busy && <button className="secondary" onClick={() => abortRef.current?.abort()}>Отменить сравнение</button>}</div>
    {status && <p role="status">{status}</p>}{error && <p role="alert">{error}</p>}
    {models.map(model => <article key={model.id}><h3>{model.label}</h3>{data.results[model.id] ? <><p style={{ whiteSpace: 'pre-wrap' }}>{data.results[model.id]?.text || '(пустой результат)'}</p><button className="secondary" disabled={busy || disabled} onClick={() => void choose(model.id)}>{data.selected === model.id ? '✓ Выбрано' : 'Выбрать этот результат'}</button></> : <p className="muted">Результата пока нет</p>}</article>)}
  </div></section>;
}
