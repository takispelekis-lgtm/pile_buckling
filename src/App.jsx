import React, { useState, useEffect } from 'react';
import { Settings, Activity, FileText, X } from 'lucide-react';

export default function App() {
  // --- State Variables ---
  const [D, setD] = useState(0.4); // Διάμετρος (m)
  const [L, setL] = useState(4.0); // Ύψος (m)
  const [K, setK] = useState(0.5); // Συντελεστής K (Αρχικά 0.5 = Πάκτωση - Πάκτωση)
  const [fc, setFc] = useState(30); // Αντοχή Σκυροδέματος (MPa)
  const [E, setE] = useState(32); // Μέτρο Ελαστικότητας (GPa)
  const [deltaPct, setDeltaPct] = useState(0.2); // Αρχική Μετακίνηση (% του L)
  const [loadPct, setLoadPct] = useState(20); // Εφαρμοζόμενο Φορτίο (% του P_sq)
  const [showReport, setShowReport] = useState(false); // Εμφάνιση Τεχνικής Έκθεσης

  // --- Derived Results ---
  const [results, setResults] = useState({
    A: 0, I: 0, W: 0, Pcr: 0, Psq: 0, Pfail: 0, Papp: 0,
    deltaInit: 0, deltaFinal: 0, magFactor: 1, 
    M_imposed: 0, M_P_delta0: 0, M_secondary: 0, M_final: 0, 
    sigAxial: 0, sigImposed: 0, sigP_delta0: 0, sigSecondary: 0, sigTotal: 0
  });

  // --- Core Math Calculation ---
  useEffect(() => {
    // 1. Ιδιότητες Διατομής
    const A = (Math.PI * Math.pow(D, 2)) / 4; // m^2
    const I = (Math.PI * Math.pow(D, 4)) / 64; // m^4
    const W = (Math.PI * Math.pow(D, 3)) / 32; // m^3 (Ροπή Αντίστασης)

    // 2. Θεωρητικά Φορτία
    // E (GPa) -> * 1e6 -> kPa. Αποτέλεσμα Pcr σε kN
    const Pcr = (Math.pow(Math.PI, 2) * (E * 1e6) * I) / Math.pow(K * L, 2);
    // fc (MPa) -> * 1e3 -> kPa. Αποτέλεσμα Psq (Squash load) σε kN
    const fc_kPa = fc * 1000;
    const Psq = A * fc_kPa;

    // 3. Αρχική Μετακίνηση (m) & Εξαναγκασμένη Ροπή (Kinematic M)
    const deltaInit = (deltaPct / 100) * L;
    const EI_kNm2 = (E * 1e6) * I;
    
    let M_imposed = 0;
    if (K === 0.5) {
      M_imposed = (6 * EI_kNm2 * deltaInit) / Math.pow(L, 2);
    } else if (K === 0.7 || K === 2.0) {
      M_imposed = (3 * EI_kNm2 * deltaInit) / Math.pow(L, 2);
    } else {
      M_imposed = 0; // K=1.0 (Άρθρωση-Άρθρωση)
    }

    // 4. Εύρεση Φορτίου Αστοχίας (Pfail)
    const sig_imposed = M_imposed / W / 1000; // Τάση μόνο από την κινηματική μετακίνηση (MPa)

    const a = W;
    const b = -(W * Pcr + A * deltaInit * Pcr + fc_kPa * A * W);
    const c = fc_kPa * A * W * Pcr - A * M_imposed * Pcr; 
    
    let Pfail = 0;
    if (sig_imposed >= fc) {
      Pfail = 0; // Αστοχεί μόνο από την κινηματική μετακίνηση!
    } else {
      const discriminant = Math.pow(b, 2) - 4 * a * c;
      if (discriminant >= 0) {
        const root1 = (-b - Math.sqrt(discriminant)) / (2 * a);
        const root2 = (-b + Math.sqrt(discriminant)) / (2 * a);
        Pfail = Math.min(root1, root2);
        if (Pfail < 0 || Pfail > Pcr) Pfail = Math.min(Pcr, Psq);
      } else {
        Pfail = 0; 
      }
    }

    // 5. Εφαρμογή φορτίου ως ποσοστό του Psq
    const Papp = Psq * (loadPct / 100);
    // Magnification factor: 1 / (1 - P/Pcr)
    const magFactor = Papp >= Pcr ? 9999 : 1 / (1 - Papp / Pcr);
    const deltaFinal = deltaInit * magFactor;

    // 6. Διαχωρισμός Ροπών & Τάσεων (MPa)
    const M_P_delta0 = Papp * deltaInit; // Ροπή 1ης τάξης λόγω αξονικού & ατέλειας
    const M_primary = M_imposed + M_P_delta0; // Συνολική Ροπή 1ης Τάξης
    const M_final = M_primary * magFactor; // Τελική συνολική ροπή (2ης Τάξης)
    const M_secondary = M_final - M_primary; // Πρόσθετη ροπή αποκλειστικά λόγω 2ης Τάξης
    
    const sigAxial = (Papp / A) / 1000;
    const sigImposed = (M_imposed / W) / 1000;
    const sigP_delta0 = (M_P_delta0 / W) / 1000;
    const sigSecondary = (M_secondary / W) / 1000;
    
    const sigTotal = sigAxial + sigImposed + sigP_delta0 + sigSecondary;

    setResults({
      A, I, W, Pcr, Psq, Pfail, Papp,
      deltaInit, deltaFinal, magFactor, 
      M_imposed, M_P_delta0, M_secondary, M_final, 
      sigAxial, sigImposed, sigP_delta0, sigSecondary, sigTotal
    });

  }, [D, L, K, fc, E, deltaPct, loadPct]);

  // --- Utilities ---
  const formatForce = (val) => val.toLocaleString('en-US', {minimumFractionDigits: 0, maximumFractionDigits: 0});
  const formatDec = (val, dec = 2) => val.toLocaleString('en-US', {minimumFractionDigits: dec, maximumFractionDigits: dec});
  const calcPct = (val) => ((val / fc) * 100).toFixed(1); // Υπολογισμός ποσοστού αντοχής

  // --- SVG Drawing Constants ---
  const svgWidth = 350;
  const svgHeight = 460; 
  const visualL = 280; 
  const baseY = 410; 
  const topY = baseY - visualL;
  const baseX = 100;
  
  const scaleX = 80; 
  const visualDeltaInit = results.deltaInit * scaleX;
  const visualDeltaFinal = Math.min(results.deltaFinal * scaleX, 220); 
  
  const isFailing = results.sigTotal >= fc || results.Papp >= results.Pcr;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-gray-50 to-indigo-100/60 p-3 md:p-6 font-sans text-gray-800 relative">
      <div className="max-w-6xl mx-auto space-y-4">
        
        {/* Header */}
        <div className="bg-white/80 backdrop-blur-md p-3 md:p-4 rounded-xl shadow-sm border border-white/50 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4 w-full md:w-auto">
            <img 
              src="https://www.upatras.gr/wp-content/uploads/upatras-2.jpg" 
              alt="Πανεπιστήμιο Πατρών" 
              className="h-10 md:h-12 object-contain"
              onError={(e) => { e.target.style.display = 'none'; }}
            />
            <div className="text-sm border-l border-gray-200 pl-4">
              <div className="font-bold text-gray-800 leading-tight">Τμήμα Πολιτικών Μηχανικών</div>
              <div className="text-gray-700 leading-tight">Π. Κ. Πελέκης <span className="text-gray-500 text-xs">| Αναπλ. Καθηγητής</span></div>
            </div>
          </div>

          <div className="text-left md:text-right w-full md:w-auto flex flex-col items-start md:items-end">
            <h1 className="text-lg md:text-xl font-bold text-gray-900 flex items-center gap-2">
              <Activity className="text-blue-600" size={20} />
              Φαινόμενα 2ης Τάξης & Λυγισμός
            </h1>
            <p className="text-gray-500 text-xs mt-0.5">Κυκλικό Υποστύλωμα Σκυροδέματος (EC2 P-Δ Διεργασία)</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          
          {/* Controls Panel */}
          <div className="lg:col-span-4 space-y-4">
            <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-100">
              <h2 className="text-lg font-semibold flex items-center gap-2 mb-4 border-b pb-2">
                <Settings size={18} className="text-gray-600" /> Παράμετροι Διατομής
              </h2>
              
              <div className="space-y-4">
                <div className="flex flex-col mb-2">
                  <label className="text-sm font-medium text-gray-700 mb-1">Συνθήκες Στήριξης</label>
                  <select 
                    value={[0.5, 0.7, 1.0, 2.0].includes(K) ? K : "custom"} 
                    onChange={(e) => {
                      if(e.target.value !== "custom") setK(Number(e.target.value));
                    }}
                    className="p-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white text-sm"
                  >
                    <option value={0.5}>Πάκτωση - Πάκτωση (K = 0.5)</option>
                    <option value={0.7}>Πάκτωση - Άρθρωση (K = 0.7)</option>
                    <option value={1.0}>Άρθρωση - Άρθρωση (K = 1.0)</option>
                    <option value={2.0}>Πάκτωση - Ελεύθερο / Πρόβολος (K = 2.0)</option>
                  </select>
                </div>
                <ControlInput label="Διάμετρος (D)" value={D} min={0.2} max={1.5} step={0.1} setter={setD} unit="m" />
                <ControlInput label="Ύψος (L)" value={L} min={2.0} max={30.0} step={0.5} setter={setL} unit="m" />
                <ControlInput label="Συντ. Ενεργού Μήκους (K)" value={K} min={0.5} max={3.0} step={0.1} setter={setK} unit="" />
                <ControlInput label="Αντοχή Σκυροδέματος (fc)" value={fc} min={16} max={60} step={2} setter={setFc} unit="MPa" />
                <ControlInput label="Μέτρο Ελαστικότητας (E)" value={E} min={20} max={45} step={1} setter={setE} unit="GPa" />
              </div>
            </div>

            <div className="bg-blue-50 p-5 rounded-xl border border-blue-100">
              <h2 className="text-lg font-semibold text-blue-900 mb-4 border-b border-blue-200 pb-2">
                Φορτίσεις & Ατέλειες
              </h2>
              <div className="space-y-3">
                <ControlInput 
                  label="Σχετική Μετακίνηση (Δo)" 
                  value={deltaPct} min={0} max={5} step={0.1} setter={setDeltaPct} 
                  unit="% L" color="blue"
                />
                <ControlInput 
                  label="Κατακόρυφο Φορτίο (P)" 
                  value={loadPct} min={0} max={100} step={1} setter={setLoadPct} 
                  unit="% P_sq" color="red"
                />
              </div>
            </div>
          </div>

          {/* Results & Canvas */}
          <div className="lg:col-span-8 flex flex-col md:flex-row gap-6">
            
            {/* Visual SVG Schema */}
            <div className="bg-white flex-1 p-4 rounded-xl shadow-sm border border-gray-100 flex flex-col items-center justify-center relative overflow-hidden">
              <h3 className="font-semibold text-gray-600 mb-2">Παραμόρφωση Συστήματος</h3>
              
              <svg width={svgWidth} height={svgHeight} className="bg-gray-50 rounded-lg border border-gray-200 shadow-inner">
                {/* Grid Lines */}
                <line x1={baseX} y1={30} x2={baseX} y2={440} stroke="#e5e7eb" strokeWidth="2" strokeDasharray="5,5" />
                
                {/* Base Support */}
                {K === 1.0 ? (
                  <g>
                    <polygon points={`${baseX},${baseY} ${baseX - 15},${baseY + 15} ${baseX + 15},${baseY + 15}`} fill="#e5e7eb" stroke="#9ca3af" strokeWidth="2" />
                    <line x1={baseX - 25} y1={baseY + 15} x2={baseX + 25} y2={baseY + 15} stroke="#9ca3af" strokeWidth="3" />
                  </g>
                ) : (
                  <g>
                    <rect x={baseX - 40} y={baseY} width="80" height="10" fill="#9ca3af" rx="2" />
                    <line x1={baseX - 30} y1={baseY+10} x2={baseX - 40} y2={baseY+20} stroke="#9ca3af" strokeWidth="2"/>
                    <line x1={baseX - 10} y1={baseY+10} x2={baseX - 20} y2={baseY+20} stroke="#9ca3af" strokeWidth="2"/>
                    <line x1={baseX + 10} y1={baseY+10} x2={baseX} y2={baseY+20} stroke="#9ca3af" strokeWidth="2"/>
                    <line x1={baseX + 30} y1={baseY+10} x2={baseX + 20} y2={baseY+20} stroke="#9ca3af" strokeWidth="2"/>
                  </g>
                )}

                {/* Initial Imperfect Shape */}
                <path 
                  d={
                    K === 2.0 || !([0.5, 0.7, 1.0].includes(K))
                      ? `M ${baseX},${baseY} Q ${baseX},${topY} ${baseX + visualDeltaInit},${topY}`
                      : K === 0.5 
                        ? `M ${baseX},${baseY} C ${baseX},${baseY - visualL/2} ${baseX + visualDeltaInit},${topY + visualL/2} ${baseX + visualDeltaInit},${topY}`
                        : K === 0.7
                          ? `M ${baseX},${baseY} C ${baseX},${baseY - visualL*0.6} ${baseX + visualDeltaInit*0.8},${topY + visualL*0.3} ${baseX + visualDeltaInit},${topY}`
                          : `M ${baseX},${baseY} Q ${baseX + visualDeltaInit/2},${baseY - visualL/2} ${baseX + visualDeltaInit},${topY}`
                  } 
                  fill="none" stroke="#9ca3af" strokeWidth="4" strokeDasharray="6,4" 
                />
                
                {/* Final Deformed Shape */}
                <path 
                  d={
                    K === 2.0 || !([0.5, 0.7, 1.0].includes(K))
                      ? `M ${baseX},${baseY} Q ${baseX},${topY} ${baseX + visualDeltaFinal},${topY}`
                      : K === 0.5 
                        ? `M ${baseX},${baseY} C ${baseX},${baseY - visualL/2} ${baseX + visualDeltaFinal},${topY + visualL/2} ${baseX + visualDeltaFinal},${topY}`
                        : K === 0.7
                          ? `M ${baseX},${baseY} C ${baseX},${baseY - visualL*0.6} ${baseX + visualDeltaFinal*0.8},${topY + visualL*0.3} ${baseX + visualDeltaFinal},${topY}`
                          : `M ${baseX},${baseY} Q ${baseX + visualDeltaFinal/2},${baseY - visualL/2} ${baseX + visualDeltaFinal},${topY}`
                  } 
                  fill="none" 
                  stroke={isFailing ? "#ef4444" : "#3b82f6"} 
                  strokeWidth={6 + (D * 5)}
                  strokeLinecap="round"
                />

                {/* Top Support */}
                {K === 0.5 && (
                  <g transform={`translate(${baseX + visualDeltaFinal}, ${topY})`}>
                    <rect x="-35" y="-10" width="70" height="10" fill="#9ca3af" rx="2" />
                    <line x1="-25" y1="-20" x2="-35" y2="-10" stroke="#9ca3af" strokeWidth="2"/>
                    <line x1="-5" y1="-20" x2="-15" y2="-10" stroke="#9ca3af" strokeWidth="2"/>
                    <line x1="15" y1="-20" x2="5" y2="-10" stroke="#9ca3af" strokeWidth="2"/>
                    <line x1="35" y1="-20" x2="25" y2="-10" stroke="#9ca3af" strokeWidth="2"/>
                  </g>
                )}
                {(K === 0.7 || K === 1.0) && (
                  <circle cx={baseX + visualDeltaFinal} cy={topY} r="7" fill="#f9fafb" stroke="#9ca3af" strokeWidth="3" />
                )}

                {/* Force Arrow P */}
                <g transform={`translate(${baseX + visualDeltaFinal}, ${topY - (K===0.5 ? 90 : (K===0.7||K===1.0 ? 85 : 80))})`}>
                  <line x1="0" y1="0" x2="0" y2="35" stroke="#ef4444" strokeWidth="4" />
                  <polygon points="-6,25 6,25 0,37" fill="#ef4444" />
                  <text x="12" y="15" fill="#ef4444" fontWeight="bold" fontSize="14">P</text>
                </g>

                {/* Delta Annotations */}
                {results.deltaInit > 0 && (
                  <>
                    <line x1={baseX} y1={topY - 15} x2={baseX + visualDeltaInit} y2={topY - 15} stroke="#6b7280" strokeWidth="1" strokeDasharray="2,2"/>
                    <text x={baseX + visualDeltaInit/2} y={topY - 20} fontSize="11" fill="#6b7280" textAnchor="middle">Δo</text>
                  </>
                )}
                
                <line x1={baseX} y1={topY - 35} x2={baseX + visualDeltaFinal} y2={topY - 35} stroke="#3b82f6" strokeWidth="2" />
                <line x1={baseX} y1={topY - 40} x2={baseX} y2={topY - 30} stroke="#3b82f6" strokeWidth="2" />
                <line x1={baseX + visualDeltaFinal} y1={topY - 40} x2={baseX + visualDeltaFinal} y2={topY - 30} stroke="#3b82f6" strokeWidth="2" />
                <text x={baseX + visualDeltaFinal/2} y={topY - 45} fontSize="13" fill="#3b82f6" fontWeight="bold" textAnchor="middle">Δ_total</text>

                {/* L Annotation */}
                <line x1={baseX - 60} y1={baseY} x2={baseX - 60} y2={topY} stroke="#4b5563" strokeWidth="1" />
                <line x1={baseX - 65} y1={baseY} x2={baseX - 55} y2={baseY} stroke="#4b5563" strokeWidth="1" />
                <line x1={baseX - 65} y1={topY} x2={baseX - 55} y2={topY} stroke="#4b5563" strokeWidth="1" />
                <text x={baseX - 70} y={baseY - visualL/2} fontSize="14" fill="#4b5563" textAnchor="middle" transform={`rotate(-90, ${baseX - 70}, ${baseY - visualL/2})`}>L = {L}m</text>
              </svg>
            </div>

            {/* Metrics Dashboard */}
            <div className="flex-1 space-y-4 flex flex-col">
              
              {/* Current State Card (Detailed Percentages) - MOVED TO TOP */}
              <div className={`p-4 rounded-xl border transition-colors shadow-sm ${isFailing ? 'bg-red-50 border-red-300' : 'bg-green-50 border-green-200'}`}>
                <h3 className={`font-bold mb-3 flex items-center gap-2 text-sm ${isFailing ? 'text-red-800' : 'text-green-800'}`}>
                  {isFailing ? 'Προσοχή: Αστοχία Διατομής!' : 'Τρέχουσα Κατάσταση Ασφαλής'}
                </h3>
                
                <div className="flex justify-between items-center mb-3 pb-3 border-b border-gray-300/50">
                  <div>
                    <span className="block text-xs text-gray-600 mb-1">Τελική Μετακίνηση (Δ_tot)</span>
                    <span className="text-lg font-bold font-mono text-blue-800">{(results.deltaFinal * 1000).toFixed(1)} mm</span>
                  </div>
                  <div className="text-right">
                    <span className="block text-xs text-gray-600 mb-1">Μεγέθυνση (1/1-P/Pcr)</span>
                    <span className="text-lg font-bold font-mono text-indigo-800">{results.magFactor > 1000 ? "Άπειρο" : formatDec(results.magFactor, 3)}</span>
                  </div>
                </div>

                {/* Stresses & Percentages Breakdown */}
                <div className="space-y-2.5">
                  <h4 className="text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">Εξάντληση Αντοχής ( % του fc )</h4>
                  
                  <StressBar label="Αξονικό Φορτίο (P/A)" value={results.sigAxial} pct={calcPct(results.sigAxial)} color="bg-blue-500" />
                  <StressBar label="Κινηματική Ροπή (M_κιν/W)" value={results.sigImposed} pct={calcPct(results.sigImposed)} color="bg-orange-500" />
                  <StressBar label="Ροπή 1ης Τάξης (P·Δo/W)" value={results.sigP_delta0} pct={calcPct(results.sigP_delta0)} color="bg-purple-500" />
                  <StressBar label="Ροπή 2ης Τάξης (M_2nd/W)" value={results.sigSecondary} pct={calcPct(results.sigSecondary)} color="bg-red-500" />
                  
                  <div className="flex justify-between text-sm font-bold mt-2 pt-2 border-t border-gray-300/50">
                    <span className="text-gray-800">Συνολική Τάση</span>
                    <span className={`font-mono ${isFailing ? 'text-red-600' : 'text-green-700'}`}>
                      {formatDec(results.sigTotal, 1)} <span className="text-xs font-normal">/ {fc} MPa</span>
                      <span className="ml-2 inline-block bg-white px-2 py-0.5 rounded shadow-sm border border-gray-200">
                        {calcPct(results.sigTotal)}%
                      </span>
                    </span>
                  </div>
                </div>
              </div>

              {/* Critical Loads Card - MOVED TO BOTTOM */}
              <div className="bg-white/80 p-4 rounded-xl shadow-sm border border-white/50">
                <h3 className="font-semibold text-gray-800 border-b pb-2 mb-3 text-sm">Δυναμικότητα Αντοχής (kN)</h3>
                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-gray-500">Θλίψη Αμιγώς (Psq)</span>
                    <span className="font-mono font-medium">{formatForce(results.Psq)}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-gray-500">Λυγισμός Euler (Pcr)</span>
                    <span className="font-mono font-medium">{formatForce(results.Pcr)}</span>
                  </div>
                  <div className="flex justify-between items-center bg-gray-50/80 p-1.5 rounded text-red-700 font-semibold border border-red-100 text-sm">
                    <span>Πραγματικό P Αστοχίας</span>
                    <span className="font-mono">{formatForce(results.Pfail)}</span>
                  </div>
                </div>
              </div>

            </div>
          </div>
        </div>
      </div>

      {/* --- Floating Action Button (FAB) for Technical Report --- */}
      <button 
        onClick={() => setShowReport(true)}
        className="fixed bottom-6 right-6 z-40 flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-3 rounded-full text-sm font-bold shadow-lg hover:shadow-xl transform hover:-translate-y-1 transition-all duration-200"
      >
        <FileText size={20} />
        <span>Τεχνική Έκθεση</span>
      </button>

      {/* --- Technical Report Modal --- */}
      {showReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/60 p-4 overflow-y-auto backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-y-auto flex flex-col relative">
            
            <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex justify-between items-center z-10">
              <h2 className="text-xl font-bold text-indigo-900 flex items-center gap-2">
                <FileText className="text-indigo-600" /> Τεύχος Υπολογισμών (Τεχνική Έκθεση)
              </h2>
              <button onClick={() => setShowReport(false)} className="p-2 hover:bg-gray-100 rounded-full text-gray-500 transition-colors">
                <X size={24} />
              </button>
            </div>

            <div className="p-6 space-y-6 text-gray-800 font-serif text-sm">
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Δεδομένα */}
                <div className="bg-gray-50 p-4 rounded-lg border border-gray-200">
                  <h3 className="font-bold text-gray-900 mb-3 border-b pb-1">1. Δεδομένα Εισόδου</h3>
                  <ul className="space-y-1 font-mono text-sm">
                    <li>Διάμετρος Διατομής: <b>D = {D} m</b></li>
                    <li>Μήκος Υποστυλώματος: <b>L = {L} m</b></li>
                    <li>Συντελεστής Στήριξης: <b>K = {K}</b> <i>(Ενεργό L_e = {formatDec(K*L)} m)</i></li>
                    <li>Αντοχή Σκυροδέματος: <b>fc = {fc} MPa</b></li>
                    <li>Μέτρο Ελαστικότητας: <b>E = {E} GPa</b> = {E * 1e6} kPa</li>
                    <li>Αρχική Μετακίνηση: <b>Δo = {formatDec(results.deltaInit, 4)} m</b> <i>({deltaPct}% του L)</i></li>
                    <li>Εφαρμοσμένο Φορτίο: <b>P = {formatForce(results.Papp)} kN</b></li>
                  </ul>
                </div>

                {/* Ιδιότητες Διατομής */}
                <div className="bg-gray-50 p-4 rounded-lg border border-gray-200">
                  <h3 className="font-bold text-gray-900 mb-3 border-b pb-1">2. Γεωμετρικά Χαρακτηριστικά</h3>
                  <div className="space-y-2">
                    <p><b>Εμβαδόν (A):</b> <br/><span className="font-mono text-blue-700">A = π·D² / 4 = π·{D}² / 4 = {formatDec(results.A, 4)} m²</span></p>
                    <p><b>Ροπή Αδράνειας (I):</b> <br/><span className="font-mono text-blue-700">I = π·D⁴ / 64 = π·{D}⁴ / 64 = {formatDec(results.I, 6)} m⁴</span></p>
                    <p><b>Ροπή Αντίστασης (W):</b> <br/><span className="font-mono text-blue-700">W = π·D³ / 32 = π·{D}³ / 32 = {formatDec(results.W, 5)} m³</span></p>
                  </div>
                </div>
              </div>

              {/* Δυναμικότητα & Λυγισμός */}
              <div>
                <h3 className="font-bold text-gray-900 mb-2 border-b pb-1">3. Κρίσιμα Φορτία & Λυγισμός</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-blue-50/50 p-3 rounded border border-blue-100">
                    <p className="mb-1"><b>Θλιπτική Δυναμικότητα (Squash Load):</b></p>
                    <p className="font-mono text-blue-800">P_sq = A · fc<br/>P_sq = {formatDec(results.A, 4)} · ({fc} · 10³)<br/><b>P_sq = {formatForce(results.Psq)} kN</b></p>
                  </div>
                  <div className="bg-blue-50/50 p-3 rounded border border-blue-100">
                    <p className="mb-1"><b>Κρίσιμο Φορτίο Λυγισμού (Euler):</b></p>
                    <p className="font-mono text-blue-800">P_cr = π² · E · I / (K·L)²<br/>P_cr = π² · {E*1000}Mpa · {formatDec(results.I, 6)} / ({K}·{L})²<br/><b>P_cr = {formatForce(results.Pcr)} kN</b></p>
                  </div>
                </div>
              </div>

              {/* Εντατικά Μεγέθη */}
              <div>
                <h3 className="font-bold text-gray-900 mb-2 border-b pb-1">4. Εντατικά Μεγέθη & Μεγέθυνση</h3>
                <div className="space-y-3 bg-white p-4 rounded border border-gray-200 shadow-sm">
                  
                  <div className="flex justify-between items-center">
                    <span><b>Κινηματική Ροπή (M_κιν):</b> <i>(Λόγω εξαναγκασμένης μετακίνησης Δo)</i><br/>
                      <span className="font-mono text-sm text-gray-600">
                        {K === 0.5 ? 'M_κιν = 6·E·I·Δo / L²' : K === 0.7 || K === 2.0 ? 'M_κιν = 3·E·I·Δo / L²' : 'M_κιν = 0 (Άρθρωση)'}
                      </span>
                    </span>
                    <span className="font-mono font-bold text-orange-600">{formatDec(results.M_imposed)} kNm</span>
                  </div>

                  <div className="flex justify-between items-center border-t pt-2">
                    <span><b>Ροπή 1ης Τάξης λόγω P (M_PΔo):</b><br/>
                      <span className="font-mono text-sm text-gray-600">M_PΔo = P · Δo = {formatForce(results.Papp)} · {formatDec(results.deltaInit, 4)}</span>
                    </span>
                    <span className="font-mono font-bold text-purple-600">{formatDec(results.M_P_delta0)} kNm</span>
                  </div>

                  <div className="flex justify-between items-center border-t pt-2 bg-indigo-50 p-2 rounded">
                    <span><b>Συντελεστής Μεγέθυνσης (β):</b><br/>
                      <span className="font-mono text-sm text-gray-600">β = 1 / (1 - P/P_cr) = 1 / (1 - {formatForce(results.Papp)} / {formatForce(results.Pcr)})</span>
                    </span>
                    <span className="font-mono font-bold text-indigo-700">{formatDec(results.magFactor, 3)}</span>
                  </div>

                  <div className="flex justify-between items-center border-t border-gray-300 pt-2">
                    <span><b>Συνολική Τελική Ροπή 2ης Τάξης (M_tot):</b><br/>
                      <span className="font-mono text-sm text-gray-600">M_tot = (M_κιν + M_PΔo) · β</span>
                    </span>
                    <span className="font-mono font-bold text-red-600">{formatDec(results.M_final)} kNm</span>
                  </div>

                </div>
              </div>

              {/* Τάσεις */}
              <div>
                <h3 className="font-bold text-gray-900 mb-2 border-b pb-1">5. Αναπτυσσόμενες Τάσεις (Έλεγχος Αντοχής)</h3>
                <div className="bg-gray-50 p-4 rounded-lg border border-gray-200">
                  <p className="mb-2">Η μέγιστη θλιπτική τάση στη διατομή υπολογίζεται από την επαλληλία: <br/> 
                  <span className="font-mono font-bold text-blue-700">σ_tot = σ_axial + σ_Mκιν + σ_PΔo + σ_2nd_order ≤ fc</span></p>
                  
                  <ul className="space-y-2 font-mono text-sm mt-4">
                    <li className="flex justify-between"><span>σ_axial = P / A</span> <span>{formatDec(results.sigAxial)} MPa</span></li>
                    <li className="flex justify-between"><span>σ_Mκιν = M_κιν / W</span> <span>{formatDec(results.sigImposed)} MPa</span></li>
                    <li className="flex justify-between"><span>σ_PΔo = M_PΔo / W</span> <span>{formatDec(results.sigP_delta0)} MPa</span></li>
                    <li className="flex justify-between border-b pb-2"><span>σ_2nd = (M_tot - M_κιν - M_PΔo) / W</span> <span>{formatDec(results.sigSecondary)} MPa</span></li>
                    <li className="flex justify-between text-base font-bold pt-1">
                      <span>ΣΥΝΟΛΙΚΗ ΤΑΣΗ (σ_tot):</span> 
                      <span className={results.sigTotal >= fc ? 'text-red-600' : 'text-green-600'}>{formatDec(results.sigTotal)} MPa</span>
                    </li>
                  </ul>
                  
                  <div className={`mt-4 p-3 rounded text-center font-bold ${results.sigTotal >= fc ? 'bg-red-100 text-red-800 border border-red-200' : 'bg-green-100 text-green-800 border border-green-200'}`}>
                    Λόγος Εξάντλησης: {calcPct(results.sigTotal)}% (Αντοχή fc = {fc} MPa)
                    {results.sigTotal >= fc && <span className="block text-sm mt-1">Η διατομή έχει αστοχήσει!</span>}
                  </div>
                </div>
              </div>

            </div>
          </div>
        </div>
      )}

    </div>
  );
}

// --- Υπο-συστατικό για την εμφάνιση των Μπαρών Ποσοστών ---
function StressBar({ label, value, pct, color }) {
  // Αν το ποσοστό ξεπερνά το 100%, κλιμακώνουμε οπτικά τη μπάρα στο 100% αλλά δείχνουμε το πραγματικό νούμερο
  const safePct = Math.min(Number(pct), 100); 
  
  return (
    <div className="mb-2">
      <div className="flex justify-between text-xs mb-1">
        <span className="text-gray-700 font-medium">{label}</span>
        <div className="text-right">
          <span className="font-mono text-gray-900 font-bold">{value.toFixed(2)} MPa</span>
          <span className="text-gray-500 ml-1">({pct}%)</span>
        </div>
      </div>
      <div className="w-full bg-gray-200 rounded-full h-2">
        <div className={`${color} h-2 rounded-full transition-all duration-300`} style={{ width: `${safePct}%` }}></div>
      </div>
    </div>
  );
}

// Utility Component for clean number inputs
function ControlInput({ label, value, min, max, step, setter, unit, color = "gray" }) {
  const focusRing = color === "blue" ? "focus:ring-blue-500" : color === "red" ? "focus:ring-red-500" : "focus:ring-gray-500";
  const bgTone = color === "blue" ? "bg-blue-50/50" : color === "red" ? "bg-red-50/50" : "bg-white";

  return (
    <div className={`flex justify-between items-center p-2 rounded border border-gray-200 ${bgTone}`}>
      <label className="text-sm font-medium text-gray-700">{label}</label>
      <div className="flex items-center gap-2">
        <input 
          type="number" 
          min={min} max={max} step={step}
          value={value} 
          onChange={(e) => setter(Number(e.target.value))}
          className={`w-20 px-2 py-1 text-sm border border-gray-300 rounded focus:outline-none focus:ring-2 ${focusRing} text-right font-mono bg-white shadow-sm`}
        />
        {unit && <span className="text-xs text-gray-500 w-8">{unit}</span>}
      </div>
    </div>
  );
}