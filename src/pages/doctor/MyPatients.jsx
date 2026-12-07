import { useEffect, useState } from 'react';
import { api } from '../../services/api';
import ResponsiveTable from '../../components/ResponsiveTable';

export default function DoctorPatientsPage() {
  const [patients, setPatients] = useState([]);

  useEffect(() => {
    api.getDoctorOverview().then((res) => setPatients(res.patients || [])).catch(() => {});
  }, []);

  const columns = [
    { key: 'patient_name', label: 'Patient', render: (r) => `${r.patient_name} (${r.patient_code})` },
    { key: 'therapy_name', label: 'Therapy' },
    { key: 'age', label: 'Age', render: (r) => r.age || '—' },
    { key: 'gender', label: 'Gender', render: (r) => r.gender || '—' },
    { key: 'patient_phone', label: 'Phone' },
    { key: 'start_date', label: 'Assigned Since' }
  ];

  return (
    <div className="card admin-fill-card">
      <ResponsiveTable
        caption="Assigned Therapy Patients"
        hideCaption
        columns={columns}
        rows={patients}
        paginated
        defaultPageSize={10}
        emptyMessage="No patients assigned yet."
      />
    </div>
  );
}
