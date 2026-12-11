// Number labels for a right-side Y axis. Drawn left-to-right and starting just right of the plot,
// so in the RTL page they never slide back over the bars.
export const RightAxisTick = ({ x, y, payload }) => (
  <text x={x + 6} y={y} direction="ltr" textAnchor="start" dominantBaseline="middle" fontSize={11} fill="#64748b">{payload.value}</text>
)
