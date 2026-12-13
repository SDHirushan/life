// The real browser SDK talks only to this in-process HTTP fixture. No project
// credentials, accounts or production data are used.
const path = require('node:path');
const users = ['alex','sam'].map((name,index) => ({
  id:'00000000-0000-4000-8000-' + String(index + 1).padStart(12,'0'),
  email:name + '@example.test', role:'authenticated', aud:'authenticated'
}));
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
const token = user => [
  encode({alg:'HS256',typ:'JWT'}),encode({sub:user.id,role:user.role,exp:2000000000}),encode('fixture')
].join('.');
const session = user => ({
  user,token_type:'bearer',access_token:token(user),refresh_token:'refresh-' + user.id,
  expires_in:3600
});
const blank = () => ({version:1,locals:{},photos:[],localImages:[]});

async function configure(context) {
  const root = path.resolve(__dirname,'..');
  const rows = new Map(), photos = new Map();
  const state = {rows,photos,requests:[],users,blank};
  await context.route(/^https?:/, async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === 'https://quest.test') {
      if (url.pathname === '/cloud-config.js') {
        return route.fulfill({contentType:'text/javascript',body:
          'window.LIFEQUEST_CLOUD_CONFIG={url:"https://fixture.supabase.test",publishableKey:"fixture-public"};'});
      }
      const file = path.resolve(root,'.' + url.pathname);
      if (!file.startsWith(root + path.sep)) return route.abort();
      return route.fulfill({path:file});
    }
    if (url.origin !== 'https://fixture.supabase.test') return route.abort();
    const method = request.method(), endpoint = url.pathname;
    const headers = {'access-control-allow-origin':'*','access-control-allow-headers':'*',
      'access-control-allow-methods':'GET,POST,PUT,PATCH,DELETE,OPTIONS'};
    const reply = (json,status = 200) => route.fulfill({status,json,headers});
    if (method === 'OPTIONS') return reply({});
    const body = request.headers()['content-type']?.includes('application/json') && request.postData()
      ? request.postDataJSON() : {};
    const user = users.find(u => request.headers().authorization === 'Bearer ' + token(u));
    state.requests.push({endpoint,method,id:user?.id});
    if (endpoint === '/auth/v1/token') {
      const signedIn = users.find(u => body.email === u.email || body.refresh_token === 'refresh-' + u.id);
      return signedIn ? reply(session(signedIn)) : reply({message:'Invalid sign in'},400);
    }
    if (endpoint === '/auth/v1/signup') return reply({id:users[0].id,email:body.email,identities:[]});
    if (endpoint === '/auth/v1/recover') return reply({});
    if (!user) return reply({message:'Not signed in'},401);
    if (endpoint === '/auth/v1/user') return state.rejectUser ? reply({message:'Session expired'},403) : reply(user);
    if (endpoint === '/auth/v1/logout') return reply({});
    const id = user.id;
    if (endpoint === '/rest/v1/lifequest_snapshots') {
      if (state.failLoad && method === 'GET') return reply({message:'Could not load'},403);
      if (state.failSave && method !== 'GET') return reply({message:'Could not save'},403);
      if (method !== 'POST' && url.searchParams.get('user_id') !== 'eq.' + id) return reply({message:'Missing owner filter'},403);
      const old = rows.get(id);
      if (method === 'GET') return reply(old ? [old] : []);
      if (method === 'POST' && old) return reply({code:'23505'},409);
      if (method === 'POST' && body.user_id !== id) return reply({message:'Wrong account'},403);
      if (method === 'PATCH' && (!old || url.searchParams.get('updated_at') !== 'eq.' + old.updated_at)) return reply([]);
      const next = {...body,user_id:id};
      rows.set(id,next);
      return reply([next],method === 'POST' ? 201 : 200);
    }
    const bucket = '/storage/v1/object/lifequest-photos';
    if (endpoint === bucket && method === 'DELETE') {
      if (body.prefixes.some(p => !p.startsWith(id + '/'))) return reply({},403);
      body.prefixes.forEach(p => photos.delete(p));
      return reply([]);
    }
    const location = endpoint.replace('/object/authenticated/', '/object/');
    if (location.startsWith(bucket + '/' + id + '/')) {
      const key = location.slice(bucket.length + 1);
      if (method === 'POST') {
        const requestBody = new Response(request.postDataBuffer(), {headers:{
          'content-type':request.headers()['content-type']
        }});
        const file = [...(await requestBody.formData()).values()].find(value => value instanceof Blob);
        photos.set(key,Buffer.from(await file.arrayBuffer()));
        return reply({Key:key,Id:'photo'});
      }
      if (photos.has(key)) return route.fulfill({headers,contentType:'image/jpeg',body:photos.get(key)});
    }
    return reply({message:'Unknown test endpoint'},404);
  });
  return state;
}

async function signIn(page, user = users[0]) {
  await page.fill('#lqc-email',user.email);
  await page.fill('#lqc-pass','example-password');
  await page.click('#lqc-signin');
  await page.waitForSelector('#today');
}
async function saved(page) {
  await page.evaluate(() => window.LQAccount.flush());
}
module.exports = {configure,signIn,saved,users,blank,session};
