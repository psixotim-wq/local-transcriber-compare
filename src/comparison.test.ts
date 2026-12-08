import { describe, expect, it } from 'vitest';
import 'fake-indexeddb/auto';
import { deleteComparison, loadComparison, models, saveComparison } from './comparison';
import { listRecordings, saveRecording } from './storage';

describe('comparison isolation', () => {
  it('stores both results and selected model separately from the original recording', async () => {
    const id = 'comparison-test';
    const recording = { id, title: 'original', createdAt: 1, audio: new Blob(['audio']), segments: [{ id: 's', text: 'edited', speaker: 'one' }] };
    await saveRecording(recording);
    const result = (text: string) => ({ text, segments: [], diarization: 'unavailable' as const });
    const value = { results: { [models[0].id]: result('small'), [models[1].id]: result('tiny'), 'gigaam-v3-ctc': result('gigaam') }, selected: 'gigaam-v3-ctc' as const };
    await saveComparison(id, value);
    expect(await loadComparison(id)).toEqual(value);
    expect((await listRecordings()).find(x => x.id === id)?.segments).toEqual(recording.segments);
    await deleteComparison(id);
    expect(await loadComparison(id)).toBeUndefined();
    expect((await listRecordings()).some(x => x.id === id)).toBe(true);
  });
});
