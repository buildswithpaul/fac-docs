import { defineConfig } from 'vitepress'

const SITE = 'https://docs.assistantcore.cloud'
const OG_DESCRIPTION =
	'Talk to your ERP. FAC (Frappe Assistant Core) is the open-source AI assistant for Frappe and ERPNext — an MCP server with OAuth, 41 tools, and a full audit trail.'

// Entity graph: teaches search engines that "FAC" and "Frappe Assistant Core"
// are the same thing, what it is, and where it lives.
const JSON_LD = JSON.stringify({
	'@context': 'https://schema.org',
	'@graph': [
		{
			'@type': 'WebSite',
			name: 'Frappe Assistant Core',
			alternateName: ['FAC', 'FAC Docs'],
			url: `${SITE}/`,
		},
		{
			'@type': 'SoftwareApplication',
			name: 'Frappe Assistant Core',
			alternateName: 'FAC',
			applicationCategory: 'BusinessApplication',
			operatingSystem: 'Linux',
			description: OG_DESCRIPTION,
			url: `${SITE}/`,
			downloadUrl: 'https://github.com/buildswithpaul/Frappe_Assistant_Core',
			softwareHelp: `${SITE}/getting-started/installation`,
			license: 'https://www.gnu.org/licenses/agpl-3.0.html',
			offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
			author: { '@type': 'Person', name: 'Paul Clinton' },
		},
	],
})

export default defineConfig({
	title: 'FAC',
	titleTemplate: ':title — Frappe Assistant Core (FAC) Docs',
	description: OG_DESCRIPTION,
	lang: 'en-US',
	cleanUrls: true,
	lastUpdated: true,

	// Migrated docs reference legacy uppercase paths and source files.
	// Set to `true` while link cleanup is in flight; tighten to a regex list later.
	ignoreDeadLinks: true,

	base: '/',

	sitemap: { hostname: SITE },

	// Per-page canonical URL (clean URLs, index.md → directory root).
	transformPageData(pageData) {
		const path = pageData.relativePath
			.replace(/index\.md$/, '')
			.replace(/\.md$/, '')
		const canonical = `${SITE}/${path}`
		pageData.frontmatter.head ??= []
		pageData.frontmatter.head.push(['link', { rel: 'canonical', href: canonical }])
	},

	head: [
		// Google Search Console ownership proof. Must stay — Google re-checks.
		[
			'meta',
			{
				name: 'google-site-verification',
				content: 'L7mCcJvP4Muk6xDmGUrgoxiiM2F7SWMzCZWc-3SAeLY',
			},
		],
		['link', { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' }],
		['meta', { name: 'theme-color', content: '#0981E3' }],
		['meta', { property: 'og:site_name', content: 'FAC — Frappe Assistant Core' }],
		['meta', { property: 'og:title', content: 'Frappe Assistant Core (FAC) — Talk to your ERP' }],
		['meta', { property: 'og:description', content: OG_DESCRIPTION }],
		['meta', { property: 'og:type', content: 'website' }],
		['meta', { property: 'og:url', content: `${SITE}/` }],
		['meta', { property: 'og:image', content: `${SITE}/og-card.png` }],
		['meta', { property: 'og:image:width', content: '1200' }],
		['meta', { property: 'og:image:height', content: '630' }],
		['meta', { name: 'twitter:card', content: 'summary_large_image' }],
		['meta', { name: 'twitter:title', content: 'Frappe Assistant Core (FAC) — Talk to your ERP' }],
		['meta', { name: 'twitter:description', content: OG_DESCRIPTION }],
		['meta', { name: 'twitter:image', content: `${SITE}/og-card.png` }],
		['script', { type: 'application/ld+json' }, JSON_LD],
	],

	themeConfig: {
		logo: '/FAC_mark.svg',
		siteTitle: 'FAC',

		nav: [
			{ text: 'Getting Started', link: '/getting-started/installation' },
			{ text: 'Features', link: '/features' },
			{ text: 'How-to', link: '/guide-me/' },
			{ text: 'Admin guides', link: '/guides/fac-admin' },
			{ text: 'FAC Chat', link: '/fac-chat/' },
			{ text: 'API', link: '/api/overview' },
			{
				text: 'Resources',
				items: [
					{ text: 'Changelog', link: '/reference/changelog' },
					{ text: 'GitHub', link: 'https://github.com/buildswithpaul/Frappe_Assistant_Core' },
					{ text: 'Report an issue', link: 'https://github.com/buildswithpaul/Frappe_Assistant_Core/issues' },
					{ text: 'Frappe Cloud Marketplace', link: 'https://cloud.frappe.io/marketplace/apps/frappe_assistant_core' },
					{ text: 'Sponsor FAC', link: 'https://github.com/sponsors/buildswithpaul' },
				],
			},
		],

		sidebar: {
			'/fac-chat/': [
				{
					text: 'FAC Chat',
					items: [
						{ text: 'Overview', link: '/fac-chat/' },
						{ text: 'Local & Private Sites', link: '/fac-chat/local-sites' },
						{ text: 'Widget in Other Apps', link: '/fac-chat/other-apps' },
						{ text: 'Files & Attachments', link: '/fac-chat/attachments' },
						{ text: 'Projects & Chat History', link: '/fac-chat/projects' },
						{ text: 'Home Page & Suggestions', link: '/fac-chat/suggestions' },
						{ text: 'Browser Diagnostics', link: '/fac-chat/browser-diagnostics' },
						{ text: 'Conversation Recall', link: '/fac-chat/conversation-recall' },
						{ text: 'Marketplace', link: '/fac-chat/marketplace' },
						{ text: 'Agents, Templates & Triggers', link: '/fac-chat/agents' },
						{ text: 'Technical (client side)', link: '/fac-chat/technical' },
					],
				},
			],

			'/getting-started/': [
				{
					text: 'Getting Started',
					items: [
						{ text: 'Installation', link: '/getting-started/installation' },
						{ text: 'Quick Start', link: '/getting-started/quick-start' },
						{ text: 'Updating FAC', link: '/getting-started/updating' },
						{ text: 'Migration from STDIO', link: '/getting-started/migration' },
					],
				},
				{
					text: 'OAuth Setup',
					collapsed: false,
					items: [
						{ text: 'OAuth Quick Start', link: '/getting-started/oauth/quick-start' },
						{ text: 'OAuth Setup Guide', link: '/getting-started/oauth/setup-guide' },
						{ text: 'OAuth Changelog', link: '/getting-started/oauth/changelog' },
					],
				},
			],

			'/guides/': [
				{
					text: 'Admin guides',
					items: [
						{ text: 'FAC Admin Page', link: '/guides/fac-admin' },
						{ text: 'Plugin Management', link: '/guides/plugin-management' },
						{ text: 'Tool Management', link: '/guides/tool-management' },
						{ text: 'Audit Log', link: '/guides/audit-log' },
						{ text: 'Tracing MCP Requests', link: '/guides/tracing-mcp-requests' },
						{ text: 'Skills', link: '/guides/skills-user-guide' },
						{ text: 'Setting Up ERPNext by Conversation', link: '/guides/setup-skills' },
						{ text: 'Bringing Your Data In', link: '/guides/data-migration' },
						{ text: 'FAC Tools in Frappe Flow', link: '/guides/flow-tools' },
						{ text: 'Prompt Templates', link: '/guides/prompt-templates' },
						{ text: 'Create a Marketplace Repo', link: '/guides/marketplace-repo' },
						{ text: 'Python Code Orchestration', link: '/guides/python-code-orchestration' },
						{ text: 'Code Execution Security', link: '/guides/code-execution-security' },
					],
				},
			],

			'/guide-me/': [
				{
					text: 'How-to',
					items: [
						{ text: 'All guides', link: '/guide-me/' },
					],
				},
				{
					text: 'Start here',
					items: [
						{ text: 'Get started with FAC Chat', link: '/guide-me/get-started' },
						{ text: 'Run an agent from a template', link: '/guide-me/agent-template' },
						{ text: 'Build a page by asking', link: '/guide-me/build-a-page' },
						{ text: 'Bring your data in', link: '/guide-me/import-data' },
					],
				},
				{
					text: 'FAC Admin',
					items: [
						{ text: 'Change a FAC setting', link: '/guide-me/fac-admin-settings' },
						{ text: 'FACO in Helpdesk, CRM & Insights', link: '/guide-me/other-frappe-apps' },
						{ text: 'Ask FAC Bot in Raven', link: '/guide-me/fac-bot-raven' },
					],
				},
				{
					text: 'FAC Chat',
					items: [
						{ text: 'Start a project', link: '/guide-me/start-a-project' },
						{ text: 'Organise your chats', link: '/guide-me/organise-chats' },
						{ text: "Review a project's memory", link: '/guide-me/project-memory' },
						{ text: 'Choose what your home shows', link: '/guide-me/home-page' },
						{ text: 'Work a CRM lead', link: '/guide-me/crm-lead' },
						{ text: 'Email a CRM lead', link: '/guide-me/crm-email' },
						{ text: 'Install FAC Chat as an app', link: '/guide-me/install-app' },
						{ text: 'Use a prompt template', link: '/guide-me/prompt-templates' },
						{ text: 'Teach FACO a skill', link: '/guide-me/create-a-skill' },
						{ text: 'Save your own prompt template', link: '/guide-me/create-a-prompt-template' },
						{ text: 'Build an agent by asking', link: '/guide-me/create-an-agent' },
						{ text: 'Answer from your documents', link: '/guide-me/knowledge-base' },
						{ text: 'Manage what FACO remembers', link: '/guide-me/memory' },
						{ text: 'Choose which model answers', link: '/guide-me/model-routing' },
						{ text: 'Credits and usage', link: '/guide-me/credits-and-usage' },
						{ text: 'Get help and track tickets', link: '/guide-me/get-support' },
						{ text: 'Rate or report an answer', link: '/guide-me/rate-answers' },
						{ text: 'Choose how tools load', link: '/guide-me/tool-loading' },
					],
				},
			],

			'/api/': [
				{
					text: 'API',
					items: [
						{ text: 'Overview', link: '/api/overview' },
						{ text: 'API Reference', link: '/api/reference' },
						{ text: 'Tool Reference', link: '/api/tool-reference' },
					],
				},
			],

			'/internals/': [
				{
					text: 'Internals',
					items: [
						{ text: 'Architecture', link: '/internals/architecture' },
						{ text: 'MCP StreamableHTTP', link: '/internals/mcp-streamable-http' },
						{ text: 'Marketplace', link: '/internals/marketplace' },
					],
				},
			],

			'/reference/': [
				{
					text: 'Reference',
					items: [
						{ text: 'Changelog', link: '/reference/changelog' },
					],
				},
			],
		},

		socialLinks: [
			{ icon: 'github', link: 'https://github.com/buildswithpaul/fac-docs' },
		],

		search: {
			provider: 'local',
		},

		// No themeConfig.footer: it only ever rendered on the landing page
		// (sidebar pages hide it), where the signed colophon already carries
		// the license + copyright line.

		editLink: {
			pattern: 'https://github.com/buildswithpaul/fac-docs/edit/main/docs/:path',
			text: 'Edit this page on GitHub',
		},

		outline: { level: [2, 3], label: 'On this page' },
	},
})
