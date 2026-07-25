// Kairos AI v4.0 — Job Applications & Pipeline Repository
/* global KairosBaseRepository, module, window */

class KairosJobRepository extends KairosBaseRepository {
  constructor() {
    super('job_applications');
  }

  async getApplications() {
    return this.findAll();
  }

  async addApplication(job) {
    return this.insert({
      company: job.company,
      role: job.role,
      location: job.location || 'Remote',
      salary: job.salary || 'Competitive',
      stage: job.stage || 'applied',
      match_score: job.matchScore || 85,
      tags: Array.isArray(job.tags) ? job.tags.join(', ') : job.tags || '',
      notes: job.notes || '',
      applied_date: job.date || new Date().toISOString(),
    });
  }

  async updateStage(id, stage) {
    return this.update(id, { stage });
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = KairosJobRepository;
} else if (typeof window !== 'undefined') {
  window.KairosJobRepository = KairosJobRepository;
}
