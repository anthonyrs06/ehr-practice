import { createRoot } from 'react-dom/client';
import { App } from './App';
import { FhirChartApi } from './fhir/api';
import './styles.css';

const chartApi = new FhirChartApi();

createRoot(document.getElementById('root')!).render(<App api={chartApi} />);
