import { useSelector } from 'react-redux';

export function useChartTheme() {
  const dark = useSelector((s) => s.ui.theme) === 'dark';
  return {
    grid: dark ? '#26324f' : '#e3e8f1', text: dark ? '#9aa8c7' : '#5b6784', primary: dark ? '#5b8cff' : '#2563eb',
    soft: dark ? '#3a4a78' : '#c9d6f3', success: '#22b35a', danger: dark ? '#f87171' : '#ef6b73', tooltipBg: dark ? '#131c30' : '#fff',
    status: { todo: '#ef6b73', in_progress: '#3b82f6', in_review: '#f5b83d', completed: '#22b35a' },
  };
}
