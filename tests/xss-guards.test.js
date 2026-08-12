/**
 * XSS regression guards (audit Phase 2).
 *
 * Static source-level guards: every previously-unescaped user-data sink in
 * the renderer must stay wrapped in an escape helper. A regression (someone
 * unwrapping escapeHtml/_escape) fails the test by resurrecting the raw
 * interpolation this file asserts must not exist.
 */
import { describe, it, expect } from 'vitest';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const RENDERER = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'renderer');

function read(rel) {
  return fs.readFileSync(path.join(RENDERER, rel), 'utf8');
}

describe('XSS guards — user/AI data must stay escaped in innerHTML templates', () => {
  it('portfolio-view: project title/category/status/updatedAt escaped', () => {
    const src = read('components/views/portfolio-view.js');
    expect(src).toContain('${escapeHtml(p.title)}');
    expect(src).toContain('${escapeHtml(p.category)}');
    expect(src).toContain('${escapeHtml(p.status)}');
    expect(src).toContain('escapeHtml(p.updatedAt)');
    expect(src).toContain('${escapeHtml(proj.title)}');
    expect(src).not.toContain('${p.title}');
    expect(src).not.toContain('${p.category}');
    expect(src).not.toContain('${p.status}');
    expect(src).not.toContain('${proj.title}');
  });

  it('productivity-view: kanban task + calendar event data escaped', () => {
    const src = read('components/views/productivity-view.js');
    expect(src).toContain('${escapeHtml(task.title)}');
    expect(src).toContain("escapeHtml(task.project || t('productivity.fallbackGeneral'))");
    expect(src).toContain("escapeHtml(task.due || t('productivity.noDate'))");
    expect(src).toContain("escapeHtml(ev.company || t('productivity.interviewFallback'))");
    expect(src).not.toContain('${task.title}');
    expect(src).not.toContain('${task.project');
    expect(src).not.toContain('${ev.company');
    expect(src).not.toContain('${ev.time');
  });

  it('career-hub: offer cards + timeline escaped', () => {
    const src = read('components/views/career-hub-view.js');
    expect(src).toContain('${escapeHtml(job.company)}');
    expect(src).toContain('${escapeHtml(job.role)}');
    expect(src).toContain("escapeHtml(job.salary || '—')");
    expect(src).toContain("escapeHtml(job.notes || t('careerHub.noNotesYet'))");
    expect(src).toContain('${escapeHtml(ev.title)}');
    expect(src).toContain('${escapeHtml(ev.subtitle)}');
    expect(src).toContain('${escapeHtml(ev.date)}');
    expect(src).not.toContain('${job.company}');
    expect(src).not.toContain('${job.role}');
    expect(src).not.toContain('${job.notes');
    expect(src).not.toContain('${ev.title}');
    expect(src).not.toContain('${ev.subtitle}');
  });

  it('reports-view: model registry + agent roster escaped', () => {
    const src = read('components/views/reports-view.js');
    expect(src).toContain('${escapeHtml(m.name)}');
    expect(src).toContain('${escapeHtml(m.model)}');
    expect(src).toContain('${escapeHtml(m.provider)}');
    expect(src).toContain('${escapeHtml(m.status)}');
    expect(src).toContain('${escapeHtml(a.name)}');
    expect(src).toContain('${escapeHtml(a.category)}');
    expect(src).not.toContain('${m.name}');
    expect(src).not.toContain('${m.model}');
    expect(src).not.toContain('${a.name}');
    expect(src).not.toContain('${a.category}');
  });

  it('marketplace-view: installed-extension metadata escaped', () => {
    const src = read('components/views/marketplace-view.js');
    expect(src).toContain('${_escape(item.title)}');
    expect(src).toContain('${_escape(item.author)}');
    expect(src).toContain('${_escape(item.description)}');
    expect(src).toContain('#${_escape(tag)}');
    expect(src).not.toContain('var(--k-t1);">${item.title}');
    expect(src).not.toContain('by ${item.author}');
    expect(src).not.toContain('text-sm); color: var(--k-t2); line-height: 1.5;">${item.description}');
    expect(src).not.toContain('#${tag}');
  });

  it('tasks-view + documents-view + agents-view metadata escaped', () => {
    const tasks = read('components/views/tasks-view.js');
    expect(tasks).toContain('${escapeHtml(task.due)}');
    expect(tasks).toContain('${escapeHtml(task.priority)}');
    expect(tasks).not.toContain('${task.due}');
    expect(tasks).not.toContain('${task.priority}');

    const docs = read('components/views/documents-view.js');
    expect(docs).not.toContain('${doc.type}');
    expect(docs).not.toContain('${doc.size}');
    expect(docs).not.toContain('${doc.updatedAt}');

    const agents = read('components/views/agents-view.js');
    expect(agents).toContain('${escapeHtml(c)}');
    expect(agents).toContain('${escapeHtml(agent.defaultModel.split(\'/\').pop())}');
    expect(agents).not.toContain('agent-cap-chip">${c}');
  });

  it('lib toasts/modals escape dynamic strings', () => {
    const auth = read('components/auth-view.js');
    expect(auth).toContain('${escapeHtml(error.message)}');
    expect(auth).not.toContain('${error.message}');

    const autosave = read('lib/autosave-manager.js');
    expect(autosave).toContain('${escapeHtml(crashData.recoveryData.message)}');
    expect(autosave).not.toContain('${crashData.recoveryData.message}');

    const cost = read('lib/cost-confirmation.js');
    expect(cost).toContain('<strong>${escapeHtml(message)}</strong>');
    expect(cost).not.toContain('<strong>${message}</strong>');
    expect(cost).not.toContain('names[op] || op;');

    const usage = read('lib/usage-dashboard.js');
    expect(usage).not.toContain('names[op] || op;');
  });

  it('escape-html.js is shared, tested, and loaded before the views', () => {
    const lib = read('lib/escape-html.js');
    expect(lib).toContain('window.escapeHtml = escapeHtml');
    expect(lib).toContain('window.escapeAttr = escapeAttr');
    expect(lib).toContain('module.exports');

    const index = read('index.html');
    const libPos = index.indexOf('lib/escape-html.js');
    expect(libPos).toBeGreaterThan(-1);
    const firstViewPos = index.indexOf('components/views/');
    expect(libPos).toBeLessThan(firstViewPos);
  });
});