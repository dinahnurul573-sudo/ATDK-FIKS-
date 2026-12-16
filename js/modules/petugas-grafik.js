(function () {
  'use strict';

  const NS = (window.SILANSIA = window.SILANSIA || {});

  async function render(container, ctx, params = {}) {
    NS.auth.assertRole(ctx.session, 'petugas');

    const [lansiaList, exams] = await Promise.all([
      NS.db.getAll('lansia_profiles'),
      NS.db.getAll('pemeriksaan')
    ]);

    const activeLansia = lansiaList
      .filter((l) => l.statusAktif !== false)
      .sort((a, b) => (a.nama || '').localeCompare(b.nama || ''));

    if (activeLansia.length === 0) {
      container.innerHTML = `
        <div class="card stack-md">
          <h1 style="margin:0;font-size:1.55rem;">Grafik Kesehatan Lansia</h1>
          <div class="alert-box info">
            Belum ada data lansia terdaftar. Silakan tambahkan data lansia pada menu <strong>Data Lansia</strong> terlebih dahulu.
          </div>
          <div>
            <button type="button" class="btn btn-primary" id="pg-go-lansia">Buka Data Lansia</button>
          </div>
        </div>
      `;
      container.querySelector('#pg-go-lansia').onclick = () => ctx.navigate('lansia');
      return;
    }

    let selectedId = params.preselectLansiaId && activeLansia.some((l) => l.id === params.preselectLansiaId)
      ? params.preselectLansiaId
      : activeLansia[0].id;
    let searchQuery = '';

    const draw = () => {
      const filteredList = activeLansia.filter((l) => {
        if (!searchQuery) return true;
        return `${l.nama} ${l.alamat} ${l.posbindu || ''}`.toLowerCase().includes(searchQuery.toLowerCase());
      });
      const person = activeLansia.find((l) => l.id === selectedId) || filteredList[0] || activeLansia[0];
      selectedId = person.id;

      const personExams = exams
        .filter((e) => e.lansiaId === person.id)
        .sort((a, b) => (a.tanggal || '').localeCompare(b.tanggal || ''));

      const labels = personExams.map((e) => NS.utils.formatDateID(e.tanggal));
      const sistolikVals = personExams.map((e) => NS.utils.toNum(e.ttv?.sistolik));
      const diastolikVals = personExams.map((e) => NS.utils.toNum(e.ttv?.diastolik));
      const bbVals = personExams.map((e) => NS.utils.toNum(e.antropometri?.bb));
      const gulaVals = personExams.map((e) => NS.utils.toNum(e.lab?.gulaDarah));
      const kolVals = personExams.map((e) => NS.utils.toNum(e.lab?.kolesterol));
      const auVals = personExams.map((e) => NS.utils.toNum(e.lab?.asamUrat));

      const hasWeight = bbVals.some((v) => Number.isFinite(v));
      const hasMetabolic = gulaVals.some(Number.isFinite) || kolVals.some(Number.isFinite);
      const hasAsamUrat = auVals.some(Number.isFinite);
      const usia = person.usia || NS.utils.calcAge(person.tanggalLahir);
      const latest = personExams[personExams.length - 1];

      container.innerHTML = `
        <div class="stack-lg">
          <div class="row-between">
            <div>
              <h1 style="margin:0;font-size:1.55rem;">Grafik Perkembangan Kesehatan Lansia</h1>
              <p style="margin:4px 0 0;color:var(--color-text-muted);">
                Pilih nama lansia untuk memantau grafik tekanan darah, berat badan, dan riwayat pemeriksaan dari waktu ke waktu.
              </p>
            </div>
            <button type="button" class="btn btn-primary" id="pg-btn-periksa">
              ${NS.icons.withLabel('plus', 'Catat Pemeriksaan Baru', 18)}
            </button>
          </div>

          <div class="card stack-md">
            <div class="form-grid">
              <div class="form-group">
                <label class="form-label" for="pg-search">Cari Nama Lansia</label>
                <input class="form-input" id="pg-search" type="search" placeholder="Ketik nama lansia..." value="${NS.utils.escapeHtml(searchQuery)}" />
              </div>
              <div class="form-group">
                <label class="form-label" for="pg-select">Pilih Lansia *</label>
                <select class="form-select" id="pg-select">
                  ${(filteredList.length ? filteredList : activeLansia).map((l) => `
                    <option value="${l.id}" ${l.id === selectedId ? 'selected' : ''}>
                      ${NS.utils.escapeHtml(l.nama)} (${l.usia || NS.utils.calcAge(l.tanggalLahir)} th — ${NS.utils.escapeHtml(l.posbindu || '-')})
                    </option>
                  `).join('')}
                </select>
              </div>
            </div>

            <div class="alert-box info row-between" style="flex-wrap:wrap;">
              <div>
                <div style="font-size:1.05rem;"><strong>${NS.utils.escapeHtml(person.nama)}</strong> (ID: <code>${NS.utils.escapeHtml(person.id)}</code>)</div>
                <div style="font-size:0.88rem;margin-top:2px;">
                  Usia: <strong>${usia} Tahun</strong> (${person.jenisKelamin === 'L' ? 'Laki-laki' : 'Perempuan'}) •
                  Alamat: <strong>${NS.utils.escapeHtml(person.alamat || '-')}</strong> •
                  Posbindu: <strong>${NS.utils.escapeHtml(person.posbindu || '-')}</strong>
                </div>
                <div style="font-size:0.84rem;margin-top:2px;">
                  Riwayat Penyakit: ${NS.utils.escapeHtml((person.riwayatPenyakit || []).join(', ') || 'Tidak ada')} •
                  Alergi: ${NS.utils.escapeHtml(person.alergi || 'Tidak ada')}
                </div>
              </div>
              <div>
                ${latest ? NS.ui.statusBadge(latest.statusRisiko, `Terakhir: ${latest.klasifikasi?.overallLabel || latest.statusRisiko}`) : '<span class="badge badge-neutral">Belum Diperiksa</span>'}
              </div>
            </div>
          </div>

          <div class="grid-2">
            ${NS.charts.renderMultiLineChart({
              title: 'Grafik Perkembangan Tekanan Darah',
              subtitle: 'Pantauan tekanan darah sistolik (atas) dan diastolik (bawah) per tanggal pemeriksaan',
              labels,
              unit: 'mmHg',
              minY: 50,
              series: [
                { label: 'Sistolik (Atas)', values: sistolikVals, color: '#dc2626' },
                { label: 'Diastolik (Bawah)', values: diastolikVals, color: '#0284c7' }
              ],
              referenceLines: [
                { value: 140, label: 'Batas Tinggi Sistolik (140)', color: '#dc2626' },
                { value: 90, label: 'Batas Tinggi Diastolik (90)', color: '#d97706' }
              ],
              emptyText: 'Belum ada data pemeriksaan tekanan darah untuk lansia ini.'
            })}

            ${hasWeight ? NS.charts.renderMultiLineChart({
              title: 'Grafik Perkembangan Berat Badan',
              subtitle: 'Perubahan berat badan lansia berdasarkan tanggal pemeriksaan',
              labels,
              unit: 'kg',
              series: [
                { label: 'Berat Badan (kg)', values: bbVals, color: '#0f766e' }
              ]
            }) : NS.charts.renderMultiLineChart({
              title: 'Grafik Berat Badan',
              subtitle: 'Menampilkan berat badan jika tersedia pada pencatatan pemeriksaan',
              labels: [],
              series: [],
              emptyText: 'Data berat badan belum dicatat pada pemeriksaan lansia ini.'
            })}
          </div>

          ${(hasMetabolic || hasAsamUrat) ? `
            <div class="grid-2">
              ${hasMetabolic ? NS.charts.renderMultiLineChart({
                title: 'Grafik Gula Darah & Kolesterol',
                subtitle: 'Riwayat hasil laboratorium sederhana berdasarkan tanggal',
                labels,
                unit: 'mg/dL',
                series: [
                  { label: 'Gula Darah', values: gulaVals, color: '#d97706' },
                  { label: 'Kolesterol Total', values: kolVals, color: '#7c3aed' }
                ],
                referenceLines: [
                  { value: 200, label: 'Batas Waspada (200)', color: '#b45309' }
                ]
              }) : ''}

              ${hasAsamUrat ? NS.charts.renderMultiLineChart({
                title: 'Grafik Asam Urat',
                subtitle: 'Perkembangan kadar asam urat dari waktu ke waktu',
                labels,
                unit: 'mg/dL',
                minY: 2,
                series: [
                  { label: 'Asam Urat', values: auVals, color: '#0284c7' }
                ],
                referenceLines: [
                  { value: person.jenisKelamin === 'P' ? 6.0 : 7.0, label: 'Batas Normal', color: '#d97706' }
                ]
              }) : ''}
            </div>
          ` : ''}

          <div class="card stack-md">
            <div class="row-between">
              <h3 class="card-title">Riwayat Hasil Pemeriksaan — ${NS.utils.escapeHtml(person.nama)} (${personExams.length})</h3>
            </div>
            ${personExams.length === 0 ? `
              <p style="color:var(--color-text-muted);margin:0;">Belum ada riwayat pemeriksaan tercatat untuk lansia ini.</p>
            ` : `
              <div class="table-wrap">
                <table class="data-table">
                  <thead>
                    <tr>
                      <th>Tanggal</th>
                      <th>Tekanan Darah</th>
                      <th>Berat / IMT</th>
                      <th>Gula Darah</th>
                      <th>Asam Urat</th>
                      <th>Kolesterol</th>
                      <th>Keluhan &amp; Catatan</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${[...personExams].reverse().map((ex) => `
                      <tr>
                        <td><strong>${NS.utils.formatDateID(ex.tanggal)}</strong></td>
                        <td>${ex.ttv?.sistolik ?? '-'} / ${ex.ttv?.diastolik ?? '-'} mmHg</td>
                        <td>${ex.antropometri?.bb ?? '-'} kg (IMT ${ex.antropometri?.imt ?? '-'})</td>
                        <td>${ex.lab?.gulaDarah ?? '-'} (${ex.lab?.jenisGula || 'GDS'})</td>
                        <td>${ex.lab?.asamUrat ?? '-'} mg/dL</td>
                        <td>${ex.lab?.kolesterol ?? '-'} mg/dL</td>
                        <td>
                          ${ex.keluhan ? `<div><strong>Keluhan:</strong> ${NS.utils.escapeHtml(ex.keluhan)}</div>` : ''}
                          <div style="font-size:0.82rem;color:var(--color-text-secondary);">${NS.utils.escapeHtml(ex.catatanPetugas || '-')}</div>
                        </td>
                        <td>${NS.ui.statusBadge(ex.statusRisiko)}</td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            `}
          </div>
        </div>
      `;

      container.querySelector('#pg-search').oninput = (e) => {
        searchQuery = e.target.value;
        const firstMatch = activeLansia.find((l) =>
          `${l.nama} ${l.alamat} ${l.posbindu || ''}`.toLowerCase().includes(searchQuery.toLowerCase())
        );
        if (firstMatch) selectedId = firstMatch.id;
        draw();
        const inp = container.querySelector('#pg-search');
        if (inp) {
          inp.focus();
          inp.setSelectionRange(inp.value.length, inp.value.length);
        }
      };

      container.querySelector('#pg-select').onchange = (e) => {
        selectedId = e.target.value;
        draw();
      };

      container.querySelector('#pg-btn-periksa').onclick = () => {
        ctx.navigate('pemeriksaan', { preselectLansiaId: selectedId });
      };
    };

    draw();
  }

  NS.views = NS.views || {};
  NS.views.petugasGrafik = { render };
})();
