const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../src/app');
const User = require('../src/models/User');
const Role = require('../src/models/Role');
const Template = require('../src/models/Template');
const Item = require('../src/models/Item');
const PublishedItem = require('../src/models/PublishedItem');
const AccessControl = require('../src/models/AccessControl');
const UserPreference = require('../src/models/UserPreference');
const branding = require('../src/config/branding');
const { RIGHTS } = require('../src/config/permissions');
const aclService = require('../src/services/aclService');

describe('GĐ NAVIGATE (Lô 2 & Lô 3) - Subitems, Favorites, Links & Advanced Search', () => {
  let mongoServer;
  let adminAgent;
  let editorAgent;
  let otherAgent;
  let editorUser;
  let folderTemplate;
  let pageTemplate;
  let renderingItem;
  let layoutItem;
  let rootItem;
  let contentItem;
  let homeItem;
  let aboutItem;
  let secretItem;
  let draftStateId;
  let approvedStateId;

  function extractCsrf(html) {
    const match = html.match(/name="_csrf"\s+value="([^"]+)"/) || html.match(/name="csrf-token"\s+content="([^"]+)"/);
    return match ? match[1] : '';
  }

  async function loginAgent(username, password) {
    const agent = request.agent(app);
    const loginPage = await agent.get('/admin/login');
    const csrf = extractCsrf(loginPage.text);
    await agent
      .post('/admin/login')
      .send({ _csrf: csrf, username, password });
    return agent;
  }

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    await mongoose.connect(mongoServer.getUri());
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    await User.deleteMany({});
    await Role.deleteMany({});
    await Template.deleteMany({});
    await Item.deleteMany({});
    await PublishedItem.deleteMany({});
    await AccessControl.deleteMany({});
    await UserPreference.deleteMany({});
    aclService.clearCache();

    const adminRole = await Role.create({ name: 'Administrator', isSystem: true });
    const editorRole = await Role.create({ name: 'Editor', isSystem: false });

    const passHash = await User.hashPassword('Admin@123456');
    await User.create({
      username: 'admin',
      email: 'admin@treecraft.local',
      passwordHash: passHash,
      fullName: 'Admin User',
      isAdmin: true,
      roles: [adminRole._id],
    });
    editorUser = await User.create({
      username: 'editor',
      email: 'editor@treecraft.local',
      passwordHash: passHash,
      fullName: 'Editor User',
      isAdmin: false,
      roles: [editorRole._id],
    });
    await User.create({
      username: 'other',
      email: 'other@treecraft.local',
      passwordHash: passHash,
      fullName: 'Other User',
      isAdmin: false,
      roles: [editorRole._id],
    });

    folderTemplate = await Template.create({ name: 'Folder', displayName: 'Folder', icon: 'folder' });
    pageTemplate = await Template.create({ name: 'Page', displayName: 'Page', icon: 'page' });

    rootItem = await Item.create({
      name: branding.ROOT_NAME,
      displayName: 'Root',
      path: branding.PATHS.ROOT,
      templateId: folderTemplate._id,
      parentId: null,
      ancestors: [],
      sortOrder: 0,
    });

    contentItem = await Item.create({
      name: 'content',
      displayName: 'Content',
      path: branding.PATHS.CONTENT,
      templateId: folderTemplate._id,
      parentId: rootItem._id,
      ancestors: [rootItem._id],
      sortOrder: 100,
    });

    layoutItem = await Item.create({
      name: 'MainLayout',
      displayName: 'Main Layout',
      path: `${branding.PATHS.LAYOUT}/Layouts/MainLayout`,
      templateId: pageTemplate._id,
      parentId: rootItem._id,
      ancestors: [rootItem._id],
      sortOrder: 10,
    });

    renderingItem = await Item.create({
      name: 'HeroBanner',
      displayName: 'Hero Banner',
      path: `${branding.PATHS.LAYOUT}/Renderings/HeroBanner`,
      templateId: pageTemplate._id,
      parentId: rootItem._id,
      ancestors: [rootItem._id],
      sortOrder: 20,
    });

    draftStateId = new mongoose.Types.ObjectId();
    approvedStateId = new mongoose.Types.ObjectId();

    aboutItem = await Item.create({
      name: 'about-us',
      displayName: 'About Us',
      path: `${branding.PATHS.CONTENT}/about-us`,
      templateId: pageTemplate._id,
      parentId: contentItem._id,
      ancestors: [rootItem._id, contentItem._id],
      sortOrder: 200,
      languages: [{ code: 'en', versions: [{ version: 1, workflowState: approvedStateId, fields: {} }] }],
    });

    homeItem = await Item.create({
      name: 'Home',
      displayName: 'Home Page',
      path: `${branding.PATHS.CONTENT}/Home`,
      templateId: pageTemplate._id,
      parentId: contentItem._id,
      ancestors: [rootItem._id, contentItem._id],
      sortOrder: 100,
      presentation: {
        shared: {
          layoutId: layoutItem._id,
          renderings: [
            { uid: new mongoose.Types.ObjectId().toString(), renderingId: renderingItem._id, placeholderKey: 'main', datasourceId: aboutItem._id },
          ],
        },
      },
      fields: {
        body: `<p>See <a data-item-id="${aboutItem._id}">About Us</a></p>`,
      },
      languages: [{ code: 'vi', versions: [{ version: 1, workflowState: draftStateId, fields: {} }] }],
    });

    secretItem = await Item.create({
      name: 'Secret',
      displayName: 'Secret Confidential',
      path: `${branding.PATHS.CONTENT}/Secret`,
      templateId: pageTemplate._id,
      parentId: contentItem._id,
      ancestors: [rootItem._id, contentItem._id],
      sortOrder: 50,
      fields: {
        ref: aboutItem._id.toString(),
      },
    });

    await PublishedItem.create({
      _id: homeItem._id,
      name: homeItem.name,
      displayName: homeItem.displayName,
      path: homeItem.path,
      templateId: pageTemplate._id,
      parentId: contentItem._id,
      ancestors: [rootItem._id, contentItem._id],
      sortOrder: 100,
    });

    await AccessControl.create([
      {
        itemId: rootItem._id,
        principalType: 'role',
        principalId: editorRole._id,
        right: RIGHTS.READ,
        access: 'allow',
        inheritance: 'both',
      },
      {
        itemId: secretItem._id,
        principalType: 'user',
        principalId: editorUser._id,
        right: RIGHTS.READ,
        access: 'deny',
        inheritance: 'both',
      },
    ]);

    adminAgent = await loginAgent('admin', 'Admin@123456');
    editorAgent = await loginAgent('editor', 'Admin@123456');
    otherAgent = await loginAgent('other', 'Admin@123456');
  });

  describe('1. Subitems API (GET /api/items/:id/subitems)', () => {
    test('Returns readable subitems sorted by sortOrder and hides denied items', async () => {
      const editorRes = await editorAgent.get(`/api/items/${contentItem._id}/subitems?db=master`);
      expect(editorRes.status).toBe(200);
      expect(editorRes.body.data.totalCount).toBe(2);
      expect(editorRes.body.data.items.map((i) => i.name)).toEqual(['Home', 'about-us']);

      const adminRes = await adminAgent.get(`/api/items/${contentItem._id}/subitems?db=master`);
      expect(adminRes.body.data.totalCount).toBe(3);
      expect(adminRes.body.data.items.map((i) => i.name)).toEqual(['Secret', 'Home', 'about-us']);
    });

    test('Handles 1,000 children efficiently with pagination limit=50', async () => {
      const bulkDocs = [];
      for (let i = 0; i < 1000; i += 1) {
        bulkDocs.push({
          name: `bulk-${i}`,
          displayName: `Bulk ${i}`,
          path: `${branding.PATHS.CONTENT}/bulk-${i}`,
          templateId: pageTemplate._id,
          parentId: contentItem._id,
          ancestors: [rootItem._id, contentItem._id],
          sortOrder: 1000 + i,
        });
      }
      await Item.insertMany(bulkDocs);

      const start = Date.now();
      const res = await adminAgent.get(`/api/items/${contentItem._id}/subitems?db=master&limit=50&cursor=0`);
      const elapsed = Date.now() - start;

      expect(res.status).toBe(200);
      expect(res.body.data.items.length).toBe(50);
      expect(res.body.data.hasMore).toBe(true);
      expect(res.body.data.nextCursor).toBe(50);
      expect(elapsed).toBeLessThan(2000);
    });
  });

  describe('2. Favorites API (/api/me/favorites*)', () => {
    test('Add, list, reorder, remove favorites per user with CSRF & IDOR isolation', async () => {
      const page = await editorAgent.get(`/admin/content-editor/${homeItem._id}`);
      const csrf = extractCsrf(page.text);

      // Missing CSRF (with x-csrf-check header to enforce in test env) -> 403
      const noCsrf = await editorAgent
        .post('/api/me/favorites')
        .set('x-csrf-check', '1')
        .send({ itemId: homeItem._id });
      expect(noCsrf.status).toBe(403);

      // Add Home and About Us
      await editorAgent.post('/api/me/favorites').set('X-CSRF-Token', csrf).send({ itemId: homeItem._id });
      await editorAgent.post('/api/me/favorites').set('X-CSRF-Token', csrf).send({ itemId: aboutItem._id });

      // Other user sees empty favorites (IDOR isolated)
      const otherFavs = await otherAgent.get('/api/me/favorites?db=master');
      expect(otherFavs.status).toBe(200);
      expect(otherFavs.body.data).toEqual([]);

      // Reorder: [aboutItem, homeItem]
      const reorderRes = await editorAgent
        .put('/api/me/favorites/order')
        .set('X-CSRF-Token', csrf)
        .send({ orderedItemIds: [aboutItem._id.toString(), homeItem._id.toString()] });
      expect(reorderRes.status).toBe(200);

      const listRes = await editorAgent.get('/api/me/favorites?db=master');
      expect(listRes.body.data.map((f) => f.itemId)).toEqual([
        aboutItem._id.toString(),
        homeItem._id.toString(),
      ]);

      // If aboutItem is soft-deleted, favorites shows "Không khả dụng" without leaking name
      await Item.updateOne({ _id: aboutItem._id }, { $set: { deleted: true, isDeleted: true } });
      const listAfterDel = await editorAgent.get('/api/me/favorites?db=master');
      expect(listAfterDel.body.data[0].available).toBe(false);
      expect(listAfterDel.body.data[0].displayName).toBe('Không khả dụng');

      // Remove favorite
      const delRes = await editorAgent
        .delete(`/api/me/favorites/${aboutItem._id}`)
        .set('X-CSRF-Token', csrf);
      expect(delRes.status).toBe(200);
    });
  });

  describe('3. Links Inspector API (GET /api/items/:id/links)', () => {
    test('Returns outgoing links and incoming referrers while hiding unreadable items', async () => {
      // Outgoing links from homeItem: pageTemplate, layoutItem, renderingItem, aboutItem
      const outRes = await editorAgent.get(`/api/items/${homeItem._id}/links?direction=out&db=master`);
      expect(outRes.status).toBe(200);
      const outIds = outRes.body.data.items.map((i) => i.itemId);
      expect(outIds).toContain(layoutItem._id.toString());
      expect(outIds).toContain(renderingItem._id.toString());
      expect(outIds).toContain(aboutItem._id.toString());

      // Incoming referrers to aboutItem:
      // Admin sees BOTH homeItem and secretItem
      const adminInRes = await adminAgent.get(`/api/items/${aboutItem._id}/links?direction=in&db=master`);
      expect(adminInRes.status).toBe(200);
      const adminInIds = adminInRes.body.data.items.map((i) => i.itemId);
      expect(adminInIds).toContain(homeItem._id.toString());
      expect(adminInIds).toContain(secretItem._id.toString());

      // Editor ONLY sees homeItem (secretItem is hidden by read ACL)
      const editorInRes = await editorAgent.get(`/api/items/${aboutItem._id}/links?direction=in&db=master`);
      expect(editorInRes.status).toBe(200);
      const editorInIds = editorInRes.body.data.items.map((i) => i.itemId);
      expect(editorInIds).toContain(homeItem._id.toString());
      expect(editorInIds).not.toContain(secretItem._id.toString());

      // Context counts match readable links
      const ctxRes = await editorAgent.get(`/api/navigate/context?itemId=${aboutItem._id}&db=master`);
      expect(ctxRes.body.data.referrersCount).toBe(editorInRes.body.data.totalCount);
    });
  });

  describe('4. Advanced Structured Search (GET /api/search)', () => {
    test('Filters by keyword, lang, workflowState, publishStatus, ACL and prevents ReDoS', async () => {
      // Search by keyword -> Secret must be hidden from editor
      const qRes = await editorAgent.get('/api/search?q=Secret&db=master');
      expect(qRes.status).toBe(200);
      expect(qRes.body.data.items).toEqual([]);

      // Search by publishStatus=published -> only homeItem
      const pubRes = await editorAgent.get('/api/search?publishStatus=published&db=master');
      expect(pubRes.status).toBe(200);
      expect(pubRes.body.data.items.map((i) => i._id)).toEqual([homeItem._id.toString()]);

      // Search by lang=en & workflowState=approvedStateId -> aboutItem
      const wfRes = await editorAgent.get(`/api/search?lang=en&workflowState=${approvedStateId}&db=master`);
      expect(wfRes.status).toBe(200);
      expect(wfRes.body.data.items.map((i) => i._id)).toEqual([aboutItem._id.toString()]);

      // ReDoS payload should safely escape and return fast
      const redosPayload = encodeURIComponent('^(([a-z])+.)+[A-Z]([a-z])+$');
      const redosRes = await editorAgent.get(`/api/search?q=${redosPayload}&limit=999&db=master`);
      expect(redosRes.status).toBe(200);
      expect(redosRes.body.data.pagination.limit).toBe(50);
    });
  });
});
