import { useState } from "react";
import { api } from "../api";
import { useToast } from "./ui";
import { DEFAULT_VOLUMES, VOLUME_FIELDS, type Volumes } from "../../shared/costModel";

/** Redigerbar tabell med kundens volymer (basfakta för prisbilagan). */
export function VolumesEditor({ projectId, volumes, onSaved }: { projectId: number; volumes?: Volumes; onSaved: () => void }) {
  const [v, setV] = useState<Volumes>(volumes ?? DEFAULT_VOLUMES);
  const [dirty, setDirty] = useState(false);
  const toast = useToast();
  return (
    <div>
      <table className="list small">
        <thead><tr><th>Volymdrivare</th><th style={{ width: 140, textAlign: "right" }}>Volym</th><th style={{ width: 140 }}>Enhet</th></tr></thead>
        <tbody>
          {VOLUME_FIELDS.map((f) => (
            <tr key={f.key}>
              <td>{f.label}</td>
              <td style={{ padding: "6px 12px" }}>
                <input
                  type="number"
                  min={0}
                  value={v[f.key]}
                  style={{ textAlign: "right", padding: "4px 8px" }}
                  onChange={(e) => {
                    setV({ ...v, [f.key]: Number(e.target.value) });
                    setDirty(true);
                  }}
                />
              </td>
              <td className="muted">{f.unit}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="btn-row" style={{ marginTop: 12 }}>
        <button
          className="btn primary small"
          disabled={!dirty}
          onClick={async () => {
            try {
              await api.put(`/api/projects/${projectId}/volumes`, { volumes: v });
              setDirty(false);
              toast("Volymerna är sparade");
              onSaved();
            } catch (e) {
              toast((e as Error).message, "error");
            }
          }}
        >
          Spara volymer
        </button>
        {dirty && <span className="small muted">Ej sparat</span>}
      </div>
    </div>
  );
}
