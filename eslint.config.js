const js = require('@eslint/js');
const prettier = require('eslint-config-prettier');

module.exports = [
  js.configs.recommended,
  prettier,
  // Common rules (applied first, can be overridden)
  {
    rules: {
      // `argsIgnorePattern` does not cover catch bindings — those need
      // `caughtErrorsIgnorePattern`, because ESLint 9 turned on `caughtErrors:
      // 'all'` by default. Without it, the deliberate `catch (_error)` idiom
      // used for genuinely-ignored failures is reported.
      'no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
      'no-console': 'off',
      semi: ['error', 'always'],
      quotes: ['error', 'single', { avoidEscape: true, allowTemplateLiterals: true }],
      eqeqeq: ['error', 'always'],
      'no-var': 'error',
      'prefer-const': 'warn',
    },
  },
  // Main process (Node.js)
  {
    files: ['src/main/**/*.js', 'src/database/**/*.js'],
    ignores: ['src/main/preload.js'], // Preload has different environment
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'commonjs',
      globals: {
        require: 'readonly',
        __dirname: 'readonly',
        __filename: 'readonly',
        process: 'readonly',
        console: 'readonly',
        Buffer: 'readonly',
        URL: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
        setInterval: 'readonly',
        clearInterval: 'readonly',
        fetch: 'readonly',
        URL: 'readonly',
      },
    },
  },
  // Preload script (hybrid environment - Node + Browser)
  {
    files: ['src/main/preload.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'commonjs',
      globals: {
        require: 'readonly',
        localStorage: 'readonly',
        console: 'readonly',
        URL: 'readonly',
      },
    },
  },
  // Renderer & Shared Client Code
  {
    files: [
      'src/renderer/**/*.js',
      'src/design/**/*.js',
      'src/repositories/**/*.js',
      'src/services/**/*.js',
      'src/i18n/**/*.js',
    ],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'script',
      globals: {
        window: 'readonly',
        document: 'readonly',
        navigator: 'readonly',
        console: 'readonly',
        localStorage: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
        setInterval: 'readonly',
        clearInterval: 'readonly',
        fetch: 'readonly',
        btoa: 'readonly',
        atob: 'readonly',
        Uint8Array: 'readonly',
        ArrayBuffer: 'readonly',
        FileReader: 'readonly',
        TextDecoder: 'readonly',
        FormData: 'readonly',
        AbortController: 'readonly',
        crypto: 'readonly',
        Blob: 'readonly',
        URL: 'readonly',
        module: 'readonly',
        PDFWorker: 'readonly',
        mammoth: 'readonly',
        pdfjsLib: 'readonly',
        Store: 'writable',
        NIMClient: 'writable',
        NIMClientWrapper: 'writable',
        PromptGuardClient: 'writable',
        CostConfirmation: 'writable',
        UsageDashboard: 'writable',
        CVParser: 'writable',
        LaTeXTemplates: 'writable',
        Logger: 'writable',
        // Engines
        AIProviderEngine: 'writable',
        RAGEngine: 'writable',
        ThemeEngine: 'writable',
        // Views (IIFE or window-assigned)
        AgentsView: 'writable',
        CareerHubView: 'writable',
        CoverLetterView: 'writable',
        PortfolioView: 'writable',
        TasksView: 'writable',
        FileManagerView: 'writable',
        TeamView: 'writable',
        ReportsView: 'writable',
        DocumentStudioView: 'writable',
        ProductivityView: 'writable',
        KairosSettingsView: 'writable',
        KairosMarketplaceView: 'writable',
        KairosKnowledgeView: 'writable',
        // i18n Engine
        KairosI18nEngine: 'writable',
        KairosI18nEN: 'writable',
        KairosI18nFR: 'writable',
        KairosI18nAR: 'writable',
        // Design System
        KairosDesignSystem: 'writable',
        KairosColorTokens: 'writable',
        KairosTypographyTokens: 'writable',
        KairosSpacingTokens: 'writable',
        KairosRadiusTokens: 'writable',
        KairosElevationTokens: 'writable',
        KairosMotionTokens: 'writable',
        KairosThemes: 'writable',
        // Database & Repositories
        KairosDatabase: 'writable',
        KairosMigrations: 'writable',
        KairosBaseRepository: 'writable',
        KairosSettingsRepository: 'writable',
        KairosChatRepository: 'writable',
        KairosJobRepository: 'writable',
        KairosMigrationService: 'writable',
        KairosLoggerService: 'writable',
        // Browser builtins used in views
        confirm: 'readonly',
        alert: 'readonly',
        Event: 'readonly',
        CustomEvent: 'readonly',
        MutationObserver: 'readonly',
        requestAnimationFrame: 'readonly',
        cancelAnimationFrame: 'readonly',
        performance: 'readonly',
        getComputedStyle: 'readonly',
      },
    },
    rules: {
      'no-redeclare': 'off',
    },
  },
  // i18n files — turn off no-unused-vars for dictionary exports
  {
    files: ['src/i18n/**/*.js'],
    rules: {
      'no-unused-vars': 'off',
    },
  },
  // Renderer views
  {
    files: ['src/renderer/components/views/**/*.js'],
    rules: {
      'no-unused-vars': 'off',
    },
  },
  // Renderer lib files (module declarations used across script tags)
  {
    files: ['src/renderer/lib/**/*.js'],
    rules: {
      'no-unused-vars': 'off',
    },
  },
  // Tests
  {
    files: ['tests/**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: {
        console: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
        setInterval: 'readonly',
        clearInterval: 'readonly',
        fetch: 'readonly',
        btoa: 'readonly',
        atob: 'readonly',
        Uint8Array: 'readonly',
        ArrayBuffer: 'readonly',
        TextEncoder: 'readonly',
        TextDecoder: 'readonly',
        AbortController: 'readonly',
        URL: 'readonly',
        Blob: 'readonly',
        globalThis: 'readonly',
        process: 'readonly',
        Buffer: 'readonly',
        localStorage: 'readonly',
        crypto: 'readonly',
        PDFWorker: 'readonly',
        mammoth: 'readonly',
        pdfjsLib: 'readonly',
        Store: 'readonly',
        NIMClient: 'readonly',
        CVParser: 'readonly',
        LaTeXTemplates: 'readonly',
      },
    },
    rules: {
      'no-unused-vars': 'off',
    },
  },
  // Config files
  {
    files: ['eslint.config.js', 'vitest.config.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'commonjs',
      globals: {
        require: 'readonly',
        __dirname: 'readonly',
        module: 'readonly',
        exports: 'readonly',
        console: 'readonly',
        process: 'readonly',
      },
    },
  },
  // Ignore list — replaces the deprecated .eslintignore file, which ESLint 10
  // no longer reads (it only emitted a deprecation warning on every run).
  {
    ignores: [
      'node_modules/',
      'dist/',
      'out/',
      'build/',
      'coverage/',
      '.kiro/',
      'src/renderer/lib/vendor/',
      '**/*.min.js',
      '**/*.min.mjs',
      '**/*.bundle.js',
    ],
  },
];
