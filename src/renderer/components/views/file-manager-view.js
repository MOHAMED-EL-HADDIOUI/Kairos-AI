// Kairos AI — File Manager View
// XSS Protection: File names rendered from Store (internal data)
// Last reviewed: 2026-07-26
/* global Store, KairosIcons */

const FileManagerView = (() => {
  const _currentPath = '/';
  const t = (key, fallback) => (window.KairosI18nEngine ? window.KairosI18nEngine.t(key, fallback) : fallback || key);

  // XSS Protection: document records come from the Store (user-uploaded titles,
  // types, sizes), so every interpolated field is escaped before rendering.
  function _escape(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function render(container) {
    const documents = Store.get('documents') || [];

    container.innerHTML = `
      <div class="file-manager-layout" style="display: grid; grid-template-columns: 240px 1fr; height: 100%; gap: var(--sp-4); padding: var(--sp-4);">
        <!-- Sidebar Tree -->
        <aside class="file-tree-panel" style="background: var(--k-s1); border: 1px solid var(--k-border); border-radius: var(--r-md); padding: var(--sp-3);">
          <h3 style="font-size: var(--text-sm); font-weight: var(--fw-semi); color: var(--k-t2); margin-bottom: var(--sp-3);">${t('fileManager.explorer')}</h3>
          <div class="tree-node" style="padding: var(--sp-2); background: var(--k-s2); border-radius: var(--r-sm); cursor: pointer; color: var(--k-violet-light); font-weight: var(--fw-medium);">
            ${KairosIcons.get('folderOpen', 14)} ${t('fileManager.workspaceRoot')}
          </div>
          <div style="padding-left: var(--sp-4); margin-top: var(--sp-2); display: flex; flex-direction: column; gap: 4px;">
            <div class="tree-subnode" style="padding: 4px var(--sp-2); cursor: pointer; border-radius: var(--r-sm); color: var(--k-t2);">${KairosIcons.get('folder', 13)} ${t('fileManager.folderResumes')}</div>
            <div class="tree-subnode" style="padding: 4px var(--sp-2); cursor: pointer; border-radius: var(--r-sm); color: var(--k-t2);">${KairosIcons.get('folder', 13)} ${t('fileManager.folderCoverLetters')}</div>
            <div class="tree-subnode" style="padding: 4px var(--sp-2); cursor: pointer; border-radius: var(--r-sm); color: var(--k-t2);">${KairosIcons.get('folder', 13)} ${t('fileManager.folderPortfolios')}</div>
            <div class="tree-subnode" style="padding: 4px var(--sp-2); cursor: pointer; border-radius: var(--r-sm); color: var(--k-t2);">${KairosIcons.get('folder', 13)} ${t('fileManager.folderExportedPdfs')}</div>
          </div>
        </aside>

        <!-- Main Content -->
        <main class="file-list-panel" style="background: var(--k-s1); border: 1px solid var(--k-border); border-radius: var(--r-md); padding: var(--sp-4); display: flex; flex-direction: column;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: var(--sp-4);">
            <div>
              <h2 style="font-size: var(--text-lg); font-weight: var(--fw-bold);">${t('fileManager.title')}</h2>
              <p style="font-size: var(--text-xs); color: var(--k-t3);">${t('fileManager.path').replace('{p}', _currentPath)}</p>
            </div>
            <button class="btn-hub-action" id="btn-upload-file">+ ${t('fileManager.addFile')}</button>
          </div>

          <div class="file-table-wrap" style="flex: 1; overflow-y: auto;">
            <table class="salary-table" style="width: 100%; border-collapse: collapse;">
              <thead>
                <tr style="text-align: left; border-bottom: 1px solid var(--k-border);">
                  <th style="padding: var(--sp-2);">${t('fileManager.colName')}</th>
                  <th style="padding: var(--sp-2);">${t('fileManager.colType')}</th>
                  <th style="padding: var(--sp-2);">${t('fileManager.colSize')}</th>
                  <th style="padding: var(--sp-2);">${t('fileManager.colUpdated')}</th>
                  <th style="padding: var(--sp-2);">${t('fileManager.colActions')}</th>
                </tr>
              </thead>
              <tbody>
                ${documents
                  .map(
                    (doc) => `
                  <tr style="border-bottom: 1px solid var(--k-border-subtle);">
                    <td style="padding: var(--sp-2); display: flex; align-items: center; gap: 8px;">
                      <span>${KairosIcons.get('document', 14)}</span> <strong>${_escape(doc.title)}</strong>
                    </td>
                    <td style="padding: var(--sp-2); color: var(--k-t3);">${_escape(doc.type)}</td>
                    <td style="padding: var(--sp-2); color: var(--k-t3);">${_escape(doc.size)}</td>
                    <td style="padding: var(--sp-2); color: var(--k-t3);">${_escape(doc.updatedAt)}</td>
                    <td style="padding: var(--sp-2);">
                      <button class="btn-contact-action" style="padding: 2px 8px;">${t('fileManager.open')}</button>
                    </td>
                  </tr>
                `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </main>
      </div>
    `;
  }

  return { render };
})();

// Published on window because app.js dispatches through `if (window.FileManagerView)`.
// `const FileManagerView` alone is a script-scoped binding, so that guard was always
// false and selecting this tab silently left the previous view on screen.
if (typeof window !== 'undefined') {
  window.FileManagerView = FileManagerView;
}
