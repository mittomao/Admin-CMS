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
const ribbonConfig = require('../src/config/ribbon');
const branding = require('../src/config/branding');
const { RIGHTS } = require('../src/config/permissions');
const userPreferenceService = require('../src/services/userPreferenceService');
const aclService = require('../src/services/aclService');

describe('GĐ NAVIGATE (Lô 1) - Ribbon, Context API, Recent Items & ACL', () => {
  let mongoServer;
  let adminAgent;
  let editorAgent;
  let otherAgent;
  let adminUser;
  let editorUser;
  let otherUser;
  let folderTemplate;
  let pageTemplate;
  let rootItem;
  let contentItem;
  let homeItem;
  let secretItem;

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

    const adminRole = await Role.create({ name: 'Administrator', isSystem: true });
    const editorRole = await Role.create({ name: 'Editor', isSystem: false });

    const passHash = await User.hashPassword('Admin@123456');
    adminUser = await User.create({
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
    otherUser = await User.create({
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

    homeItem = await Item.create({
      name: 'Home',
      displayName: 'Home',
      path: `${branding.PATHS.CONTENT}/Home`,
      templateId: pageTemplate._id,
      parentId: contentItem._id,
      ancestors: [rootItem._id, contentItem._id],
      sortOrder: 100,
    });

    secretItem = await Item.create({
      name: 'Secret',
      displayName: 'Secret Page',
      path: `${branding.PATHS.CONTENT}/Secret`,
      templateId: pageTemplate._id,
      parentId: contentItem._id,
      ancestors: [rootItem._id, contentItem._id],
      sortOrder: 200,
    });

    // Published copies for db=web tests
    await PublishedItem.create([
      {
        _id: rootItem._id,
        name: rootItem.name,
        displayName: rootItem.displayName,
        path: rootItem.path,
        templateId: folderTemplate._id,
        parentId: null,
        ancestors: [],
        sortOrder: 0,
      },
      {
        _id: contentItem._id,
        name: contentItem.name,
        displayName: contentItem.displayName,
        path: contentItem.path,
        templateId: folderTemplate._id,
        parentId: rootItem._id,
        ancestors: [rootItem._id],
        sortOrder: 100,
      },
      {
        _id: homeItem._id,
        name: homeItem.name,
        displayName: homeItem.displayName,
        path: homeItem.path,
        templateId: pageTemplate._id,
        parentId: contentItem._id,
        ancestors: [rootItem._id, contentItem._id],
        sortOrder: 100,
      },
    ]);

    // Grant editor read/write on rootItem (inheriting down), but deny read on secretItem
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
        itemId: rootItem._id,
        principalType: 'role',
        principalId: editorRole._id,
        right: RIGHTS.WRITE,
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

  describe('1. Ribbon Configuration', () => {
    test('NAVIGATE tab is enabled with Write, Navigate, Search groups and all buttons', () => {
      const navTab = ribbonConfig.tabs.find((t) => t.id === 'navigate');
      expect(navTab).toBeDefined();
      expect(navTab.isDisabled).toBe(false);
      expect(navTab.groups.map((g) => g.title)).toEqual(['Write', 'Navigate', 'Search']);

      const actionIds = navTab.groups.flatMap((g) => g.actions.map((a) => a.id));
      expect(actionIds).toEqual([
        'btn-nav-save',
        'btn-nav-open',
        'btn-nav-back',
        'btn-nav-forward',
        'btn-nav-up',
        'btn-nav-subitems',
        'btn-nav-home',
        'btn-nav-favorites',
        'btn-nav-links',
        'btn-nav-search',
      ]);
    });

    test('Content Editor renders enabled NAVIGATE tab in HTML', async () => {
      const res = await adminAgent.get(`/admin/content-editor/${homeItem._id}`);
      expect(res.status).toBe(200);
      expect(res.text).toContain('id="ribbon-tab-navigate"');
      expect(res.text).toContain('id="btn-nav-back"');
      expect(res.text).toContain('id="btn-nav-forward"');
      expect(res.text).toContain('id="btn-nav-up"');
      expect(res.text).toContain('id="btn-nav-subitems"');
      expect(res.text).toContain('id="btn-nav-home"');
      expect(res.text).toContain('id="btn-nav-favorites"');
      expect(res.text).toContain('id="btn-nav-links"');
      expect(res.text).toContain('id="btn-nav-search"');
    });
  });

  describe('2. Context Endpoint (GET /api/navigate/context)', () => {
    test('Returns correct context for root item (canNavigateUp=false) and child item (canNavigateUp=true)', async () => {
      const rootRes = await adminAgent.get(`/api/navigate/context?itemId=${rootItem._id}&db=master`);
      expect(rootRes.status).toBe(200);
      expect(rootRes.body.data.canNavigateUp).toBe(false);
      expect(rootRes.body.data.parentId).toBeNull();
      expect(rootRes.body.data.subitemsCount).toBe(1);
      expect(rootRes.body.data.homeItemId).toBe(homeItem._id.toString());
      expect(rootRes.body.data.isHomeFallback).toBe(false);

      const homeRes = await adminAgent.get(`/api/navigate/context?itemId=${homeItem._id}&db=master`);
      expect(homeRes.status).toBe(200);
      expect(homeRes.body.data.canNavigateUp).toBe(true);
      expect(homeRes.body.data.parentId).toBe(contentItem._id.toString());
      expect(homeRes.body.data.canSave).toBe(true);
      expect(homeRes.body.data.subitemsCount).toBe(0);
    });

    test('Respects read ACL: hides denied subitems and disables Up if parent is denied', async () => {
      // Editor sees only 1 child under Content (Home), Secret is hidden
      const contentRes = await editorAgent.get(`/api/navigate/context?itemId=${contentItem._id}&db=master`);
      expect(contentRes.status).toBe(200);
      expect(contentRes.body.data.subitemsCount).toBe(1);

      // Admin sees 2 children under Content (Home + Secret)
      const adminContentRes = await adminAgent.get(`/api/navigate/context?itemId=${contentItem._id}&db=master`);
      expect(adminContentRes.body.data.subitemsCount).toBe(2);

      // If editor is denied on contentItem, Up from homeItem should be disabled
      await AccessControl.create({
        itemId: contentItem._id,
        principalType: 'user',
        principalId: editorUser._id,
        right: RIGHTS.READ,
        access: 'deny',
        inheritance: 'thisItem',
      });
      aclService.clearCache();

      const homeRes = await editorAgent.get(`/api/navigate/context?itemId=${homeItem._id}&db=master`);
      expect(homeRes.status).toBe(200);
      expect(homeRes.body.data.canNavigateUp).toBe(false);
      expect(homeRes.body.data.parentId).toBeNull();
    });

    test('Home falls back to Content root when Start item is missing or unreadable', async () => {
      await AccessControl.create({
        itemId: homeItem._id,
        principalType: 'user',
        principalId: editorUser._id,
        right: RIGHTS.READ,
        access: 'deny',
        inheritance: 'both',
      });

      const res = await editorAgent.get(`/api/navigate/context?itemId=${contentItem._id}&db=master`);
      expect(res.status).toBe(200);
      expect(res.body.data.homeItemId).toBe(contentItem._id.toString());
      expect(res.body.data.isHomeFallback).toBe(true);
    });

    test('Works in db=web (read-only) with canSave=false', async () => {
      const res = await adminAgent.get(`/api/navigate/context?itemId=${homeItem._id}&db=web`);
      expect(res.status).toBe(200);
      expect(res.body.data.db).toBe('web');
      expect(res.body.data.canSave).toBe(false);
      expect(res.body.data.canNavigateUp).toBe(true);
    });
  });

  describe('3. Recent Items (GET/POST /api/me/recent)', () => {
    test('Records recent items deduplicated, newest first, isolated per user, and respects read ACL', async () => {
      const page = await editorAgent.get(`/admin/content-editor/${homeItem._id}`);
      const csrf = extractCsrf(page.text);

      // Record contentItem then homeItem
      const r1 = await editorAgent
        .post('/api/me/recent')
        .set('X-CSRF-Token', csrf)
        .send({ itemId: contentItem._id, db: 'master' });
      expect(r1.status).toBe(200);

      const r2 = await editorAgent
        .post('/api/me/recent')
        .set('X-CSRF-Token', csrf)
        .send({ itemId: homeItem._id, db: 'master' });
      expect(r2.status).toBe(200);

      // Re-open contentItem -> should move to top without duplicate
      await editorAgent
        .post('/api/me/recent')
        .set('X-CSRF-Token', csrf)
        .send({ itemId: contentItem._id, db: 'master' });

      const listRes = await editorAgent.get('/api/me/recent?db=master');
      expect(listRes.status).toBe(200);
      expect(listRes.body.data.map((i) => i._id)).toEqual([
        contentItem._id.toString(),
        homeItem._id.toString(),
      ]);

      // Other user must NOT see editor's recent items (IDOR protection)
      const otherList = await otherAgent.get('/api/me/recent?db=master');
      expect(otherList.status).toBe(200);
      expect(otherList.body.data).toEqual([]);

      // Editor cannot record unauthorized secretItem
      const forbiddenRec = await editorAgent
        .post('/api/me/recent')
        .set('X-CSRF-Token', csrf)
        .send({ itemId: secretItem._id, db: 'master' });
      expect(forbiddenRec.status).toBe(403);
    });

    test('Caps recentItems at maximum 20 entries', async () => {
      for (let i = 1; i <= 25; i += 1) {
        const it = await Item.create({
          name: `item-${i}`,
          displayName: `Item ${i}`,
          path: `${branding.PATHS.CONTENT}/item-${i}`,
          templateId: pageTemplate._id,
          parentId: contentItem._id,
          ancestors: [rootItem._id, contentItem._id],
          sortOrder: i,
        });
        await userPreferenceService.recordRecentItem(adminUser._id, it._id);
      }

      const items = await userPreferenceService.getRecentItems(adminUser, 'master');
      expect(items.length).toBe(20);
      expect(items[0].name).toBe('item-25');
    });
  });
});
