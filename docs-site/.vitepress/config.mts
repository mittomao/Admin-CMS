import { defineConfig } from 'vitepress';

export default defineConfig({
  title: 'Treecraft CMS',
  description: 'Hệ thống Quản trị Nội dung Phân cấp (Hierarchical XM CMS) — Node.js, Express, EJS SSR & MongoDB',
  lang: 'vi-VN',
  base: process.env.VITEPRESS_BASE || '/',
  cleanUrls: true,
  lastUpdated: true,

  themeConfig: {
    siteTitle: 'Treecraft CMS',
    nav: [
      { text: 'Bắt đầu', link: '/guide/introduction' },
      { text: 'Biên tập viên', link: '/editor/content-editor' },
      { text: 'Lập trình viên', link: '/developer/templates-and-fields' },
      { text: 'Vận hành & Bảo mật', link: '/ops/security' },
    ],

    sidebar: [
      {
        text: '1. Bắt đầu (Getting Started)',
        collapsed: false,
        items: [
          { text: 'Giới thiệu Treecraft CMS', link: '/guide/introduction' },
          { text: 'Cài đặt nhanh (Quick Start)', link: '/guide/quick-start' },
          { text: 'Kiến trúc Core & Site', link: '/guide/core-and-site' },
          { text: 'Môi trường & Database (dbGuard)', link: '/guide/environments' },
        ],
      },
      {
        text: '2. Dành cho Biên tập viên',
        collapsed: false,
        items: [
          { text: 'Sử dụng Content Editor', link: '/editor/content-editor' },
          { text: 'Tab NAVIGATE & Tìm kiếm', link: '/editor/navigate-tab' },
          { text: 'Quy trình Workflow & Publish', link: '/editor/workflow-and-publish' },
          { text: 'Media Library & Multi-Site', link: '/editor/media-and-multisite' },
        ],
      },
      {
        text: '3. Dành cho Lập trình viên',
        collapsed: false,
        items: [
          { text: 'Templates & 30+ Custom Fields', link: '/developer/templates-and-fields' },
          { text: 'Presentation (Layout & EJS)', link: '/developer/presentation-ejs' },
          { text: 'YAML Serialization & Sync', link: '/developer/serialization-yaml' },
        ],
      },
      {
        text: '4. Vận hành & Bảo mật',
        collapsed: false,
        items: [
          { text: 'Bảo mật hệ thống & ACL', link: '/ops/security' },
          { text: 'Sao lưu & Phục hồi (Backup)', link: '/ops/backup-restore' },
          { text: 'Triển khai với Docker', link: '/ops/docker-deployment' },
        ],
      },
    ],

    socialLinks: [
      { icon: 'github', link: 'https://github.com/mittomao/Admin-CMS' },
    ],

    search: {
      provider: 'local',
      options: {
        translations: {
          button: {
            buttonText: 'Tìm kiếm tài liệu',
            buttonAriaLabel: 'Tìm kiếm tài liệu',
          },
          modal: {
            noResultsText: 'Không tìm thấy kết quả cho',
            resetButtonTitle: 'Xóa bộ lọc',
            footer: {
              selectText: 'Chọn',
              navigateText: 'Di chuyển',
              closeText: 'Đóng',
            },
          },
        },
      },
    },

    outline: {
      level: [2, 3],
      label: 'Trên trang này',
    },

    docFooter: {
      prev: 'Trang trước',
      next: 'Trang tiếp',
    },

    footer: {
      message: 'Phát triển trên nền tảng Node.js, Express, EJS SSR & MongoDB.',
      copyright: '© 2026 Treecraft CMS',
    },
  },
});
