(function () {
  'use strict';

  const NS = (window.SILANSIA = window.SILANSIA || {});

  async function render(container, ctx) {
    NS.auth.assertRole(ctx.session, 'lansia');

    const lid = ctx.session.userId;
    const [lansia, exams] = await Promise.all([
      NS.db.getById('lansia_profiles', lid),
      NS.db.getByIndex('pemeriksaan', 'lansiaId', lid)
    ]);

    const chronological = [...exams].sort((a, b) => (a.tanggal || '').localeCompare(b.tanggal || ''));
    const latest = chronological.length > 0 ? chronological[chronological.length - 1] : null;
    const previous = chronological.length > 1 ? chronological[chronological.length - 2] : null;

    const labels = chronological.map((e) => NS.utils.formatDateID(e.tanggal));
    const sistolikVals = chronological.map((e) => NS.utils.toNum(e.ttv?.sistolik));
    const diastolikVals = chronological.map((e) => NS.utils.toNum(e.ttv?.diastolik));
    const bbVals = chronological.map((e) => NS.utils.toNum(e.antropometri?.bb));
    const hasWeight = bbVals.some((v) => Number.isFinite(v));

    container.innerHTML = `
      <div class="stack-lg">
        <div class="row-between">
          <div>
            <h1 style="margin:0;font-size:var(--text-2xl);">Grafik Kesehatan Saya</h1>
            <p style="margin:4px 0 0;color:var(--color-text-secondary);">
              Pantau perkembangan tekanan darah dan berat badan Bapak/Ibu (${NS.utils.escapeHtml(lansia?.nama || ctx.session.nama)}) dari waktu ke waktu.
            </p>
          </div>
          <button type="button" class="btn btn-soft btn-lg" id="lg-speak-summary">
            ${NS.icons.withLabel('speaker', 'Bacakan Ringkasan Grafik', 22)}
          </button>
        </div>

        <div class="alert-box info">
          <strong>Penting:</strong> Grafik ini hanya merupakan media pemantauan kesehatan pribadi di rumah dan <strong>bukan pengganti diagnosis atau pemeriksaan langsung oleh dokter maupun petugas kesehatan</strong>.
        </div>

        ${!latest ? `
          <div class="card stack-md">
            <h2 class="card-title">Belum Ada Data Pemeriksaan</h2>
            <p style="margin:0;color:var(--color-text-secondary);">
              Grafik akan tampil otomatis setelah kader atau petugas kesehatan mencatat hasil pemeriksaan Posyandu/Posbindu untuk Bapak/Ibu.
            </p>
          </div>
        ` : `
          <div class="grid-2">
            <div class="card stack-sm" style="border-left:6px solid var(--color-primary);">
              <div class="row-between">
                <span class="kpi-label">Hasil Pemeriksaan Terbaru</span>
                <span class="badge badge-info">${NS.utils.formatDateID(latest.tanggal)}</span>
              </div>
              <div style="font-size:var(--text-2xl);font-weight:800;color:var(--color-text);">
                Tensi: ${latest.ttv?.sistolik ?? '-'} / ${latest.ttv?.diastolik ?? '-'} mmHg
              </div>
              <div style="font-size:var(--text-sm);color:var(--color-text-secondary);">
                Berat Badan: <strong>${latest.antropometri?.bb ?? '-'} kg</strong> •
                Gula Darah: <strong>${latest.lab?.gulaDarah ?? '-'} mg/dL</strong>
              </div>
              <div>
                ${NS.ui.statusBadge(latest.statusRisiko, latest.klasifikasi?.statusPerParam?.tekananDarah?.label || latest.klasifikasi?.overallLabel)}
              </div>
            </div>

            <div class="card stack-sm" style="border-left:6px solid var(--color-border-strong);">
              <div class="row-between">
                <span class="kpi-label">Hasil Pemeriksaan Sebelumnya</span>
                <span class="badge badge-neutral">${previous ? NS.utils.formatDateID(previous.tanggal) : 'Baru 1x Periksa'}</span>
              </div>
              ${previous ? `
                <div style="font-size:var(--text-2xl);font-weight:800;color:var(--color-text-secondary);">
                  Tensi: ${previous.ttv?.sistolik ?? '-'} / ${previous.ttv?.diastolik ?? '-'} mmHg
                </div>
                <div style="font-size:var(--text-sm);color:var(--color-text-secondary);">
                  Berat Badan: <strong>${previous.antropometri?.bb ?? '-'} kg</strong> •
                  Gula Darah: <strong>${previous.lab?.gulaDarah ?? '-'} mg/dL</strong>
                </div>
                <div>${NS.ui.statusBadge(previous.statusRisiko, previous.klasifikasi?.statusPerParam?.tekananDarah?.label || previous.klasifikasi?.overallLabel)}</div>
              ` : `
                <p style="margin:6px 0 0;color:var(--color-text-secondary);">
                  Ini adalah pemeriksaan pertama Anda yang tercatat. Pemeriksaan berikutnya akan dibandingkan di sini.
                </p>
              `}
            </div>
          </div>

          ${NS.charts.renderMultiLineChart({
            title: 'Grafik Perubahan Tekanan Darah Dari Waktu ke Waktu',
            subtitle: 'Garis merah = angka atas (sistolik). Garis biru = angka bawah (diastolik). Garis putus-putus = batas atas normal.',
            labels,
            unit: 'mmHg',
            minY: 50,
            series: [
              { label: 'Tekanan Atas (Sistolik)', values: sistolikVals, color: '#dc2626' },
              { label: 'Tekanan Bawah (Diastolik)', values: diastolikVals, color: '#0284c7' }
            ],
            referenceLines: [
              { value: 140, label: 'Batas Tinggi (140)', color: '#dc2626' },
              { value: 90, label: 'Batas Bawah Tinggi (90)', color: '#d97706' }
            ]
          })}

          ${hasWeight ? NS.charts.renderMultiLineChart({
            title: 'Grafik Riwayat Berat Badan',
            subtitle: 'Perubahan berat badan Anda dari pemeriksaan ke pemeriksaan',
            labels,
            unit: 'kg',
            series: [
              { label: 'Berat Badan (kg)', values: bbVals, color: '#0f766e' }
            ]
          }) : ''}

          <div class="card stack-md">
            <div class="row-between">
              <h2 class="card-title">Catatan Tanggal &amp; Riwayat Tekanan Darah</h2>
              <button type="button" class="btn btn-soft btn-sm" id="lg-go-riwayat">Lihat Semua Detail Periksa</button>
            </div>
            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Tanggal Pemeriksaan</th>
                    <th>Tekanan Darah</th>
                    <th>Berat Badan</th>
                    <th>Keterangan</th>
                  </tr>
                </thead>
                <tbody>
                  ${[...chronological].reverse().map((ex) => `
                    <tr>
                      <td><strong>${NS.utils.formatDateID(ex.tanggal)}</strong></td>
                      <td><strong>${ex.ttv?.sistolik ?? '-'} / ${ex.ttv?.diastolik ?? '-'} mmHg</strong></td>
                      <td>${ex.antropometri?.bb ? `${ex.antropometri.bb} kg` : '-'}</td>
                      <td>${NS.ui.statusBadge(ex.statusRisiko, ex.klasifikasi?.statusPerParam?.tekananDarah?.label || ex.klasifikasi?.overallLabel)}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        `}
      </div>
    `;

    const speakBtn = container.querySelector('#lg-speak-summary');
    if (speakBtn) {
      speakBtn.onclick = () => {
        if (!latest) {
          NS.audio.speak('Belum ada data hasil pemeriksaan dari petugas Posyandu.');
          return;
        }
        const prevText = previous
          ? `Pemeriksaan sebelumnya tanggal ${NS.utils.formatDateID(previous.tanggal)} tekanan darah ${previous.ttv?.sistolik || 0} per ${previous.ttv?.diastolik || 0}.`
          : '';
        NS.audio.speak(
          `Hasil pemeriksaan terbaru tanggal ${NS.utils.formatDateID(latest.tanggal)}. Tekanan darah ${latest.ttv?.sistolik || 0} per ${latest.ttv?.diastolik || 0}, status ${latest.klasifikasi?.statusPerParam?.tekananDarah?.label || 'tercatat'}. ${prevText}`
        );
      };
    }

    const goRiwayat = container.querySelector('#lg-go-riwayat');
    if (goRiwayat) {
      goRiwayat.onclick = () => ctx.navigate('pemeriksaan');
    }
  }

  NS.views = NS.views || {};
  NS.views.lansiaGrafik = { render };
})();
