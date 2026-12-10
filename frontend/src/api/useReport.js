import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { analyzeExport, fetchReport } from './reportApi'

export const reportKey = ['report']

// The report screen reads from here (loading / error / data states)
export function useReport() {
  return useQuery({ queryKey: reportKey, queryFn: fetchReport })
}

// The upload screen calls this; on success the report is put in the cache for the report screen
export function useAnalyze() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: analyzeExport,
    onSuccess: (report) => qc.setQueryData(reportKey, report),
  })
}
