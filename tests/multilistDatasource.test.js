const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const Item = require('../src/models/Item');
const PublishedItem = require('../src/models/PublishedItem');
const Template = require('../src/models/Template');
const datasourceField = require('../src/fields/definitions/datasource');
const multilistField = require('../src/fields/definitions/multilist');
const templateService = require('../src/services/templateService');
const siteResolver = require('../src/services/siteResolver');
const siteRenderer = require('../src/services/siteRenderer');
const siteController = require('../src/controllers/site/siteController');
const publishService = require('../src/services/publishService');
const referenceService = require('../src/services/referenceService');
const contentEditorController = require('../src/controllers/admin/contentEditorController');

describe('Multilist + Datasource (content/Settings) Integration Suite', () => {
  let mongoServer;
  let folderTpl;
  let pageTpl;
  let dataTpl;
  let contentRoot;
  let homeItem;
  let settingsFolder;
  let reviewsFolder;
  let otherFolder;
  let review1;
  let review2;
  let outsideReview;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    await mongoose.connection.db.dropDatabase();

    folderTpl = await Template.create({
      name: 'Folder',
      displayName: 'Folder',
      path: '/root/templates/common/Folder',
      icon: 'folder',
      sections: [],
    });

    dataTpl = await Template.create({
      name: 'ReviewItem',
      displayName: 'Review Item',
      path: '/root/templates/Project/Data/ReviewItem',
      icon: 'settings',
      sections: [
        {
          name: 'Data',
          fields: [
            { name: 'name', title: 'Name', type: 'Single-Line Text' },
            { name: 'comment', title: 'Comment', type: 'Multi-Line Text' },
          ],
        },
      ],
    });

    pageTpl = await Template.create({
      name: 'ReviewsPage',
      displayName: 'Reviews Page',
      path: '/root/templates/Project/Pages/ReviewsPage',
      icon: 'ti ti-file',
      sections: [
        {
          name: 'Reviews Section',
          fields: [
            { name: 'ReviewsListDatasource', title: 'Reviews Datasource', type: 'Datasource', shared: true },
            {
              name: 'ReviewsList',
              title: 'Danh sách đánh giá',
              type: 'Multilist',
              source: 'datasource=ReviewsListDatasource;template=ReviewItem;includeSubfolders=true;displayField=name',
            },
            { name: 'SecondListDatasource', title: 'Second Datasource', type: 'Datasource', shared: true },
            {
              name: 'SecondList',
              title: 'Second List',
              type: 'Multilist',
              source: 'datasource=SecondListDatasource;template=ReviewItem;includeSubfolders=true',
            },
          ],
        },
      ],
    });

    contentRoot = await Item.create({
      name: 'content',
      displayName: 'Content',
      path: '/root/content',
      templateId: folderTpl._id,
      ancestors: [],
    });

    homeItem = await Item.create({
      name: 'Home',
      displayName: 'Home',
      path: '/root/content/Home',
      parentId: contentRoot._id,
      ancestors: [contentRoot._id],
      templateId: pageTpl._id,
      languages: [{ code: 'vi', versions: [{ version: 1, fields: new Map() }] }],
    });

    settingsFolder = await Item.create({
      name: 'settings',
      displayName: 'Settings',
      path: '/root/content/settings',
      parentId: contentRoot._id,
      ancestors: [contentRoot._id],
      templateId: folderTpl._id,
    });

    reviewsFolder = await Item.create({
      name: 'danh-gia-khach-hang',
      displayName: 'Đánh giá khách hàng',
      path: '/root/content/settings/danh-gia-khach-hang',
      parentId: settingsFolder._id,
      ancestors: [contentRoot._id, settingsFolder._id],
      templateId: folderTpl._id,
    });

    otherFolder = await Item.create({
      name: 'nhom-khac',
      displayName: 'Nhóm khác',
      path: '/root/content/settings/nhom-khac',
      parentId: settingsFolder._id,
      ancestors: [contentRoot._id, settingsFolder._id],
      templateId: folderTpl._id,
    });

    const nameFid = dataTpl.sections[0].fields[0]._id.toString();
    const commentFid = dataTpl.sections[0].fields[1]._id.toString();

    review1 = await Item.create({
      name: 'hoang-nam',
      displayName: 'Hoàng Nam',
      path: '/root/content/settings/danh-gia-khach-hang/hoang-nam',
      parentId: reviewsFolder._id,
      ancestors: [contentRoot._id, settingsFolder._id, reviewsFolder._id],
      templateId: dataTpl._id,
      sortOrder: 10,
      languages: [{ code: 'vi', versions: [{ version: 1, fields: new Map([[nameFid, 'Hoàng Nam'], [commentFid, 'Tuyệt vời']]) }] }],
    });

    review2 = await Item.create({
      name: 'thanh-huong',
      displayName: 'Thanh Hương',
      path: '/root/content/settings/danh-gia-khach-hang/thanh-huong',
      parentId: reviewsFolder._id,
      ancestors: [contentRoot._id, settingsFolder._id, reviewsFolder._id],
      templateId: dataTpl._id,
      sortOrder: 20,
      languages: [{ code: 'vi', versions: [{ version: 1, fields: new Map([[nameFid, 'Thanh Hương'], [commentFid, 'Rất tốt']]) }] }],
    });

    outsideReview = await Item.create({
      name: 'ngoai-pham-vi',
      displayName: 'Ngoài phạm vi',
      path: '/root/content/settings/nhom-khac/ngoai-pham-vi',
      parentId: otherFolder._id,
      ancestors: [contentRoot._id, settingsFolder._id, otherFolder._id],
      templateId: dataTpl._id,
      languages: [{ code: 'vi', versions: [{ version: 1, fields: new Map([[nameFid, 'Outside'], [commentFid, 'Hidden']]) }] }],
    });
  });

  describe('Field definitions: Datasource & Multilist', () => {
    it('validates and sanitizes Datasource ObjectId', () => {
      expect(datasourceField.validate('', { required: true, title: 'DS' })).toContain('bắt buộc');
      expect(datasourceField.validate('not-an-id', { title: 'DS' })).toContain('ID item hợp lệ');
      const validId = new mongoose.Types.ObjectId().toHexString();
      expect(datasourceField.validate(validId, { required: true })).toBeNull();
      expect(datasourceField.sanitize(`  ${validId}  `)).toBe(validId);
    });

    it('parses Multilist source string without root= and validates min/max', () => {
      const cfg = multilistField.parseSource('datasource=ReviewsListDatasource;template=ReviewItem;max=2;min=1;includeSubfolders=false;displayField=name');
      expect(cfg).toEqual({
        datasource: 'ReviewsListDatasource',
        template: 'ReviewItem',
        max: 2,
        min: 1,
        allowDuplicates: false,
        includeSubfolders: false,
        displayField: 'name',
      });

      const id1 = new mongoose.Types.ObjectId().toHexString();
      const id2 = new mongoose.Types.ObjectId().toHexString();
      const id3 = new mongoose.Types.ObjectId().toHexString();
      const def = { name: 'ReviewsList', title: 'Reviews', source: 'datasource=ReviewsListDatasource;max=2;min=1' };

      expect(multilistField.validate([], def)).toContain('ít nhất 1');
      expect(multilistField.validate([id1, id2, id3], def)).toContain('vượt quá 2');
      expect(multilistField.validate([id1, id2], def)).toBeNull();
    });
  });

  describe('Template Builder validation', () => {
    it('rejects adding Multilist without valid Datasource folder ID and accepts valid folder ID on Template', async () => {
      const secId = dataTpl.sections[0]._id;
      await expect(
        templateService.addField(dataTpl._id, secId, {
          name: 'BrokenList',
          title: 'Broken',
          type: 'Multilist',
          source: 'datasource=not-an-id;template=ReviewItem',
        })
      ).rejects.toThrow(/hợp lệ/);

      const updated = await templateService.addField(dataTpl._id, secId, {
        name: 'DirectList',
        title: 'Direct List',
        type: 'Multilist',
        source: `datasource=${reviewsFolder._id.toString()};template=ReviewItem`,
        config: { datasourceId: reviewsFolder._id.toString(), template: 'ReviewItem' },
      });

      const fields = updated.sections[0].fields;
      const ml = fields.find((f) => f.name === 'DirectList');
      expect(ml).toBeTruthy();
      expect(ml.type).toBe('Multilist');
      expect(ml.source).toContain(reviewsFolder._id.toString());
    });
  });

  describe('API: multilist-options & resolve-multilist-items', () => {
    const mockRes = () => {
      const r = {};
      r.json = jest.fn((data) => {
        r.body = data;
        return r;
      });
      r.status = jest.fn(() => r);
      return r;
    };

    it('returns empty with clear reason when datasource is empty, invalid, or non-folder', async () => {
      const res1 = mockRes();
      await contentEditorController.getMultilistOptions({ query: { datasourceId: '' }, session: {} }, res1, jest.fn());
      expect(res1.body.validDatasource).toBe(false);
      expect(res1.body.reason).toContain('Chưa chọn');
      expect(res1.body.items).toEqual([]);

      const res2 = mockRes();
      await contentEditorController.getMultilistOptions({ query: { datasourceId: new mongoose.Types.ObjectId().toHexString() }, session: {} }, res2, jest.fn());
      expect(res2.body.validDatasource).toBe(false);
      expect(res2.body.items).toEqual([]);

      const res3 = mockRes();
      await contentEditorController.getMultilistOptions({ query: { datasourceId: review1._id.toString() }, session: {} }, res3, jest.fn());
      expect(res3.body.validDatasource).toBe(false);
      expect(res3.body.reason).toContain('không phải thư mục');
    });

    it('returns only matching template items under datasource and flags out-of-datasource items', async () => {
      const resOpt = mockRes();
      await contentEditorController.getMultilistOptions(
        { query: { datasourceId: reviewsFolder._id.toString(), template: 'ReviewItem', displayField: 'name' }, session: {} },
        resOpt,
        jest.fn()
      );
      expect(resOpt.body.validDatasource).toBe(true);
      expect(resOpt.body.items.map((i) => i.name)).toEqual(['hoang-nam', 'thanh-huong']);
      expect(resOpt.body.items[0].displayValue).toBe('Hoàng Nam');

      const resSel = mockRes();
      await contentEditorController.resolveMultilistItems(
        {
          body: {
            ids: [review1._id.toString(), outsideReview._id.toString()],
            datasourceId: reviewsFolder._id.toString(),
            template: 'ReviewItem',
          },
          session: {},
        },
        resSel,
        jest.fn()
      );
      expect(resSel.body.items[0].outOfDatasource).toBe(false);
      expect(resSel.body.items[1].outOfDatasource).toBe(true);
    });
  });

  describe('Non-page Settings behavior: 404, Sitemap, NavItems, Publish & References', () => {
    beforeEach(async () => {
      // Publish contentRoot, settingsFolder, reviewsFolder, review1, homeItem to Web
      const docs = [contentRoot, homeItem, settingsFolder, reviewsFolder, otherFolder, review1, review2, outsideReview];
      for (const d of docs) {
        await PublishedItem.create({
          _id: d._id,
          name: d.name,
          displayName: d.displayName,
          path: d.path,
          parentId: d.parentId,
          ancestors: d.ancestors,
          templateId: d.templateId,
          sortOrder: d.sortOrder || 100,
          languages: [{ code: 'vi', publishedVersion: 1, fields: d.languages?.[0]?.versions?.[0]?.fields || new Map() }],
          isDeleted: false,
        });
      }
    });

    it('returns 404 NotFoundError when accessing /settings or Settings data items publicly', async () => {
      await expect(siteResolver.resolve('/settings')).rejects.toThrow();
      await expect(siteResolver.resolve('/settings/danh-gia-khach-hang')).rejects.toThrow();
      await expect(siteResolver.resolve('/settings/danh-gia-khach-hang/hoang-nam')).rejects.toThrow();
    });

    it('excludes Settings folders and Data items from sitemap.xml and navItems()', async () => {
      const req = { get: () => 'localhost:5505', protocol: 'http' };
      let xmlOut = '';
      const res = {
        setHeader: jest.fn(),
        send: jest.fn((body) => {
          xmlOut = body;
        }),
      };
      await siteController.getSitemapXml(req, res, jest.fn());
      expect(xmlOut).not.toContain('hoang-nam');
      expect(xmlOut).not.toContain('danh-gia-khach-hang');
      expect(xmlOut).not.toContain('settings');

      const nav = await siteRenderer.resolveNavItems(false);
      expect(nav.some((n) => n.name === 'settings' || n.name === 'hoang-nam')).toBe(false);
    });

    it('blocks deleting Settings folder when referenced as Datasource in Template Standard Values', async () => {
      pageTpl.standardValues = new Map([
        ['vi', { value: new Map([['1', { fields: new Map([['ReviewsListDatasource', reviewsFolder._id.toString()]]) }]]) }],
      ]);
      await pageTpl.save();

      const refs = await referenceService.findReferences(reviewsFolder._id);
      expect(refs.canDelete).toBe(false);
      expect(refs.references.some((r) => r.referenceType === 'DATASOURCE' && r.severity === 'BLOCK')).toBe(true);
    });

    it('resolves Multilist IDs and Datasource ID as relatedItems in publishService', async () => {
      const pageWithMultilist = {
        _id: new mongoose.Types.ObjectId(),
        templateId: pageTpl._id,
        sharedFields: new Map([['ReviewsListDatasource', reviewsFolder._id.toString()]]),
        languages: [
          {
            code: 'vi',
            versions: [{ version: 1, fields: new Map([['ReviewsList', [review1._id.toString(), review2._id.toString()]]]) }],
          },
        ],
      };

      const related = await publishService.resolveRelatedItems(pageWithMultilist);
      const relatedIds = related.map((r) => r._id.toString());
      expect(relatedIds).toContain(reviewsFolder._id.toString());
      expect(relatedIds).toContain(review1._id.toString());
      expect(relatedIds).toContain(review2._id.toString());
    });
  });

  describe('SiteRenderer items() helper scoping & security', () => {
    beforeEach(async () => {
      for (const d of [reviewsFolder, otherFolder, review1, review2, outsideReview]) {
        await PublishedItem.create({
          _id: d._id,
          name: d.name,
          displayName: d.displayName,
          path: d.path,
          parentId: d.parentId,
          ancestors: d.ancestors,
          templateId: d.templateId,
          languages: [{ code: 'vi', publishedVersion: 1, fields: d.languages?.[0]?.versions?.[0]?.fields || new Map() }],
          isDeleted: false,
        });
      }
    });

    it('returns clean DTOs under template datasource, skips out-of-datasource items, and keeps two Multilists isolated', async () => {
      pageTpl.sections[0].fields[1].source = `datasource=${reviewsFolder._id.toString()};template=ReviewItem;includeSubfolders=true`;
      pageTpl.sections[0].fields[3].source = `datasource=${otherFolder._id.toString()};template=ReviewItem;includeSubfolders=true`;
      await pageTpl.save();

      const contextFields = {
        ReviewsList: [review1._id.toString(), outsideReview._id.toString(), review2._id.toString()],
        SecondList: [outsideReview._id.toString(), review1._id.toString()],
      };

      const firstItems = await siteRenderer.resolveMultilistFieldItems('ReviewsList', contextFields, homeItem, 'vi', false);
      expect(firstItems).toHaveLength(2);
      expect(firstItems[0].name).toBe('Hoàng Nam');
      expect(firstItems[1].name).toBe('Thanh Hương');
      // Must NOT leak internal _id or Settings path
      expect(firstItems[0]._id).toBeUndefined();
      expect(firstItems[0].path).toBeUndefined();

      const secondItems = await siteRenderer.resolveMultilistFieldItems('SecondList', contextFields, homeItem, 'vi', false);
      expect(secondItems).toHaveLength(1);
      expect(secondItems[0].name).toBe('Outside');
    });
  });
});
