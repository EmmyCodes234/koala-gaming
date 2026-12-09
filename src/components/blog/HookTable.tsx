import { HookLetters } from "./Prose";

const ROWS = [
  { word: "ASTER", front: "BCEFGLMPRTVW", back: "NST", total: 15 },
  { word: "ASHED", front: "BCDFGHLMPRSTW", back: "", total: 13 },
  { word: "ASHES", front: "BCDFGHLMPRSTW", back: "", total: 13 },
  { word: "ICKER", front: "BDHKLNPRSTWY", back: "S", total: 13 },
  { word: "ARKED", front: "BCDHKLMNPRWY", back: "", total: 12 },
  { word: "AWING", front: "CDHJKLMPRSTY", back: "", total: 12 },
  { word: "OWING", front: "BCDJLMRSTVWY", back: "", total: 12 },
  { word: "ACKER", front: "BDHJLPRSTWY", back: "S", total: 12 },
];

export function HookTable() {
  return (
    <div className="my-9 overflow-hidden rounded-[22px] border border-[#EDE8DE]">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] border-collapse text-left">
          <caption className="sr-only">
            The eight five-letter CSW24 words with the most hooks.
          </caption>
          <thead>
            <tr className="bg-[#111111] text-[11px] font-bold uppercase tracking-[0.12em] text-white">
              <th scope="col" className="px-4 py-3 font-bold">Word</th>
              <th scope="col" className="px-4 py-3 font-bold">Front hooks</th>
              <th scope="col" className="px-4 py-3 font-bold">Back hooks</th>
              <th scope="col" className="px-4 py-3 text-right font-bold">Total</th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map((row, index) => (
              <tr
                key={row.word}
                className={index % 2 === 0 ? "bg-white" : "bg-[#FBFAF6]"}
              >
                <th
                  scope="row"
                  className="whitespace-nowrap px-4 py-3 text-[14px] font-bold tracking-[0.06em] text-[#111111]"
                >
                  {row.word}
                </th>
                <td className="px-4 py-3">
                  {row.front ? (
                    <HookLetters letters={row.front} size={22} />
                  ) : (
                    <span className="text-[13px] text-[#b3aa9b]">none</span>
                  )}
                </td>
                <td className="px-4 py-3">
                  {row.back ? (
                    <HookLetters letters={row.back} size={22} />
                  ) : (
                    <span className="text-[13px] text-[#b3aa9b]">none</span>
                  )}
                </td>
                <td className="px-4 py-3 text-right text-[15px] font-bold tabular-nums text-[#111111]">
                  {row.total}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
