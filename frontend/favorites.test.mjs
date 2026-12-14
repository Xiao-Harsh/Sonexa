import { createServer } from 'vite';
import assert from 'node:assert/strict';
import test from 'node:test';

test('authentication and favourites requests', async t => {
  const server = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true } });
  globalThis.window = new EventTarget();
  globalThis.window.location = new URL('https://sonexamusic.vercel.app/register');
  try {
    const { useAuthStore } = await server.ssrLoadModule('/src/store/authStore.ts');
    const { useLibraryStore: store, isFavorite } = await server.ssrLoadModule('/src/store/libraryStore.ts');
    const { default: client } = await server.ssrLoadModule('/src/api/axiosClient.ts');
    await t.test('public forms send JSON only and session refresh keeps its protection', async () => {
      client.defaults.adapter = async config => {
        assert.equal(config.headers.get('Content-Type'), 'application/json');
        assert.equal(config.headers.has('X-Sonexa'), config.url === '/auth/refresh');
        assert.equal(config.headers.has('X-Sonexa-Account'), false);
        return { config, data: { success: true } };
      };
      for (const path of ['/auth/register', '/auth/login', '/auth/refresh']) {
        await client.post(path, {});
      }
    });
    useAuthStore.setState({ user: { id: 9 }, isAuthenticated: true });
    const track = { id: 'one', title: 'Song', user: { name: 'Artist' } };
    const liked = () => isFavorite(store.getState().favorites, track.id);
    const calls = [];
    let finish;
    client.defaults.adapter = config => {
      calls.push(config);
      return new Promise(resolve => {
        finish = (success = true) => resolve({ config, data: { success } });
      });
    };
    const tick = () => new Promise(resolve => setImmediate(resolve));
    const first = store.getState().likeTrack(track);
    assert.equal(liked(), true);
    await tick();
    assert.equal(calls[0].headers.get('X-Sonexa'), '1');
    assert.equal(calls[0].headers.get('X-Sonexa-Account'), '9');
    assert.equal(calls[0].headers.has('Authorization'), false);
    store.getState().unlikeTrack(track.id);
    assert.equal(liked(), false);
    store.getState().likeTrack(track);
    finish();
    await first;
    assert.equal(calls.length, 1);
    assert.equal(liked(), true);
    const remove = store.getState().unlikeTrack(track.id);
    await tick();
    finish(false);
    await remove;
    assert.equal(liked(), true);
    const last = store.getState().unlikeTrack(track.id);
    await tick();
    useAuthStore.setState({ user: null, isAuthenticated: false });
    finish(false);
    await last;
    assert.equal(liked(), false);
    assert.equal(store.getState().undoRemoval, null);
  } finally {
    await server.close();
    delete globalThis.window;
  }
});
