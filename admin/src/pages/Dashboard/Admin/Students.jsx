
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { apiRequest } from '../../../utils/api';
import StudentsHero from '../../../components/admin/students/StudentsHero';
import StudentAnalyticsCards from '../../../components/admin/students/StudentAnalyticsCards';
import StudentInsightsStrip from '../../../components/admin/students/StudentInsightsStrip';
import StudentTable from '../../../components/admin/students/StudentTable';
import AddStudentModal from '../../../components/admin/students/AddStudentModal';

const statusLabels = {
  approved: 'Active',
  pending: 'Pending',
  suspended: 'Suspended',
  rejected: 'Inactive',
};

const statusValues = {
  Active: 'approved',
  Pending: 'pending',
  Suspended: 'suspended',
  Inactive: 'rejected',
};

const normalizeStudent = (user) => {
  const enrollments = user.enrollments || [];
  const courses = enrollments
    .map((item) => item.course?.title)
    .filter(Boolean);

  return {
    ...user,
    id: user.id,
    name: user.name || '',
    email: user.email || '',
    avatar: user.avatar || null,
    enrolledCourse: user.enrolledCourse || courses.join(', ') || 'No enrollment',
    mentorName: user.mentorName || null,
    progress: Number(user.progress || 0),
    status: statusLabels[user.status] || user.status || 'Inactive',
    joinedDate: user.createdAt
      ? new Date(user.createdAt).toISOString().slice(0, 10)
      : '',
    certificates: Number(user.certificates || 0),
    streak: user.streak ?? null,
    enrollmentsCount: Number(user.enrollmentsCount ?? enrollments.length),
  };
};

const escapeHtml = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[char]);

const Students = () => {
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);

  const [profile, setProfile] = useState(null);
  const [editStudent, setEditStudent] = useState(null);
  const [editForm, setEditForm] = useState({
    name: '',
    email: '',
    status: 'approved',
  });
  const [saving, setSaving] = useState(false);

  const loadStudents = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const result = await apiRequest('/v1/admin/users?role=user&limit=1000');
      const users = Array.isArray(result.data)
        ? result.data
        : result.data?.users || [];

      setStudents(users.map(normalizeStudent));
    } catch (requestError) {
      setError(requestError.message || 'Unable to load students.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStudents();
  }, [loadStudents]);

  const handleAddStudent = async (formData) => {
    try {
      setError('');
      setMessage('');

      await apiRequest('/v1/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          name: formData.name,
          email: formData.email,
          password: formData.password,
          avatar: formData.avatar,
          status: statusValues[formData.status] || 'pending',
        }),
      });

      setShowAddModal(false);
      setMessage('Student added successfully.');
      await loadStudents();
    } catch (requestError) {
      setError(requestError.message || 'Unable to add student.');
    }
  };

  const handleViewProfile = async (student) => {
    try {
      setError('');
      const result = await apiRequest(`/v1/admin/users/${student.id}`);
      setProfile(result.data);
    } catch (requestError) {
      setError(requestError.message || 'Unable to load student profile.');
    }
  };

  const handleEdit = (student) => {
    setEditStudent(student);
    setEditForm({
      name: student.name,
      email: student.email,
      status: statusValues[student.status] || 'pending',
    });
    setError('');
  };

  const handleSaveEdit = async (event) => {
    event.preventDefault();

    if (!editStudent) return;

    try {
      setSaving(true);
      setError('');

      await apiRequest(`/v1/admin/users/${editStudent.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: editForm.name.trim(),
          email: editForm.email.trim(),
          status: editForm.status,
        }),
      });

      setEditStudent(null);
      setMessage('Student updated successfully.');
      await loadStudents();
    } catch (requestError) {
      setError(requestError.message || 'Unable to update student.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (student) => {
    const confirmed = window.confirm(
      `Are you sure you want to delete ${student.name}? This action cannot be undone.`
    );

    if (!confirmed) return;

    try {
      setError('');
      await apiRequest(`/v1/admin/users/${student.id}`, {
        method: 'DELETE',
      });

      setMessage('Student deleted successfully.');
      await loadStudents();
    } catch (requestError) {
      setError(requestError.message || 'Unable to delete student.');
    }
  };

  const handleExport = async () => {
  try {
    const firstResult = await apiRequest(
      '/v1/admin/users?role=user&page=1&limit=1000'
    );

    const allUsers = Array.isArray(firstResult.data)
      ? [...firstResult.data]
      : [...(firstResult.data?.users || [])];

    const totalPages = Number(firstResult.meta?.totalPages || 1);

    for (let page = 2; page <= totalPages; page++) {
      const result = await apiRequest(
        `/v1/admin/users?role=user&page=${page}&limit=1000`
      );

      const pageUsers = Array.isArray(result.data)
        ? result.data
        : result.data?.users || [];

      allUsers.push(...pageUsers);
    }

    const exportStudents = allUsers.map(normalizeStudent);
   if (!exportStudents.length) {
      setMessage('There are no students to export.');
      return;
    }

    const columns = [
      'Name',
      'Email',
      'Course',
      'Status',
      'Progress',
      'Joined Date',
    ];

       const rows = exportStudents.map((student) => [
      student.name,
      student.email,
      student.enrolledCourse,
      student.status,
      `${student.progress}%`,
      student.joinedDate,
    ]);
    const escapeCsvValue = (value) => {
      let safeValue = String(value ?? '');

      if (/^[\s]*[=+\-@]/.test(safeValue)) {
        safeValue = `'${safeValue}`;
      }

      return `"${safeValue.replace(/"/g, '""')}"`;
    };

    const csv = [columns, ...rows]
      .map((row) => row.map(escapeCsvValue).join(','))
      .join('\n');
    const blob = new Blob(['\uFEFF' + csv], {
      type: 'text/csv;charset=utf-8;',
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'students-export.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);

   setMessage(`Successfully exported ${exportStudents.length} students.`);
  } catch (requestError) {
    setError(requestError.message || 'Unable to export students.');
  }
};
  const handleGenerateReport = async () => {
  const reportWindow = window.open('', '_blank');

  if (!reportWindow) {
    setError('Please allow pop-ups to generate the report.');
    return;
  }

  try {
    setError('');

    const firstResult = await apiRequest(
      '/v1/admin/users?role=user&page=1&limit=1000'
    );

    const allUsers = Array.isArray(firstResult.data)
      ? [...firstResult.data]
      : [...(firstResult.data?.users || [])];

    const totalPages = Number(firstResult.meta?.totalPages || 1);

    for (let page = 2; page <= totalPages; page++) {
      const result = await apiRequest(
        `/v1/admin/users?role=user&page=${page}&limit=1000`
      );

      const pageUsers = Array.isArray(result.data)
        ? result.data
        : result.data?.users || [];

      allUsers.push(...pageUsers);
    }

    const reportStudents = allUsers.map(normalizeStudent);

    const rows = reportStudents.map((student) => `
      <tr>
        <td>${escapeHtml(student.name)}</td>
        <td>${escapeHtml(student.email)}</td>
        <td>${escapeHtml(student.enrolledCourse)}</td>
        <td>${escapeHtml(student.status)}</td>
        <td>${escapeHtml(student.progress)}%</td>
        <td>${escapeHtml(student.joinedDate)}</td>
      </tr>
    `).join('');

    const count = (status) =>
      reportStudents.filter((student) => student.status === status).length;

    reportWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Student Management Report</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 30px; color: #222; }
            h1 { margin-bottom: 5px; }
            .summary { margin: 25px 0; display: flex; gap: 20px; flex-wrap: wrap; }
            .summary div { padding: 15px; border: 1px solid #ddd; border-radius: 8px; }
            table { width: 100%; border-collapse: collapse; margin-top: 20px; }
            th, td { border: 1px solid #ddd; padding: 10px; text-align: left; }
            th { background: #f2f2f2; }
            @media print { body { padding: 0; } }
          </style>
        </head>
        <body>
          <h1>Student Management Report</h1>
          <p>Generated: ${escapeHtml(new Date().toLocaleString())}</p>
          <div class="summary">
            <div><strong>Total Students</strong><h2>${reportStudents.length}</h2></div>
            <div><strong>Active Students</strong><h2>${count('Active')}</h2></div>
            <div><strong>Pending Students</strong><h2>${count('Pending')}</h2></div>
            <div><strong>Suspended Students</strong><h2>${count('Suspended')}</h2></div>
            <div><strong>Inactive Students</strong><h2>${count('Inactive')}</h2></div>
          </div>
          <h2>Student Directory</h2>
          <table>
            <thead>
              <tr>
                <th>Name</th><th>Email</th><th>Course</th>
                <th>Status</th><th>Progress</th><th>Joined</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </body>
      </html>
    `);

    reportWindow.document.close();
    reportWindow.focus();
    reportWindow.print();

    setMessage(`Report generated for ${reportStudents.length} students.`);
  } catch (requestError) {
    reportWindow.close();
    setError(requestError.message || 'Unable to generate report.');
  }
};
  const growth = useMemo(() => {
    if (!students.length) return '0%';

    const threshold = new Date();
    threshold.setDate(threshold.getDate() - 30);

    const recent = students.filter(
      (student) => student.joinedDate && new Date(student.joinedDate) >= threshold
    ).length;

    return `${Math.round((recent / students.length) * 100)}%`;
  }, [students]);

  return (
    <div className="space-y-6 md:space-y-8 animate-fade-in relative z-10 pb-16 min-h-full rounded-2xl p-4 md:p-6 border border-border shadow-sm bg-card/60 backdrop-blur-xl font-body">
      <StudentsHero
        totalCount={students.length.toLocaleString()}
        monthlyGrowth={growth}
        onAddStudent={() => setShowAddModal(true)}
        onExport={handleExport}
        onGenerateReport={handleGenerateReport}
      />

      <StudentAnalyticsCards students={students} />
      <StudentInsightsStrip students={students} />

      <div className="flex justify-between items-center gap-3">
        {loading && <p className="text-sm text-muted-foreground">Loading students...</p>}
        <button
          type="button"
          onClick={loadStudents}
          disabled={loading}
          className="ml-auto px-4 py-2 rounded-xl border border-border text-sm hover:bg-muted disabled:opacity-50"
        >
          {loading ? 'Refreshing...' : 'Refresh Students'}
        </button>
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">{error}</p>
      )}

      {message && (
        <p role="status" className="text-sm text-green-600">{message}</p>
      )}

      <StudentTable
        students={students}
        onViewProfile={handleViewProfile}
        onNotify={(student) => {
          window.alert(
            `Notifications are not available yet. No message was sent to ${student.email}.`
          );
        }}
        onEdit={handleEdit}
        onDelete={handleDelete}

      />

      {showAddModal && (
        <AddStudentModal
          onClose={() => setShowAddModal(false)}
          onAdd={handleAddStudent}
        />
      )}

      {profile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-2xl max-h-[85vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-5">
              <h2 className="text-xl font-bold">Student Profile</h2>
              <button onClick={() => setProfile(null)} className="text-xl">Ã—</button>
            </div>

            <div className="space-y-3 text-sm">
              <p><strong>Name:</strong> {profile.name}</p>
              <p><strong>Email:</strong> {profile.email}</p>
              <p><strong>Status:</strong> {statusLabels[profile.status] || profile.status}</p>
              <p><strong>Joined:</strong> {profile.createdAt ? new Date(profile.createdAt).toLocaleDateString() : 'â€”'}</p>
              <p><strong>Bio:</strong> {profile.bio || 'No bio available'}</p>

              <div className="pt-3 border-t border-border">
                <h3 className="font-semibold mb-2">Enrollments</h3>
                {profile.enrollments?.length ? (
                  profile.enrollments.map((enrollment) => (
                    <div key={enrollment.id} className="rounded-lg border border-border p-3 mb-2">
                      <p className="font-medium">{enrollment.course?.title || 'Course'}</p>
                      <p className="text-muted-foreground">
                        Completed lessons: {enrollment.completedLessons?.length || 0}
                      </p>
                    </div>
                  ))
                ) : (
                  <p className="text-muted-foreground">No course enrollments.</p>
                )}
              </div>
            </div>

            <button
              onClick={() => setProfile(null)}
              className="mt-6 w-full rounded-xl bg-blue-600 text-white py-2.5"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {editStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl"
          >
            <h2 className="text-xl font-bold mb-5">Edit Student</h2>

            <label className="block text-sm font-medium mb-1">Name</label>
            <input
              required
              value={editForm.name}
              onChange={(event) =>
                setEditForm({ ...editForm, name: event.target.value })
              }
              className="w-full rounded-xl border border-border bg-input p-3 mb-4"
            />

            <label className="block text-sm font-medium mb-1">Email</label>
            <input
              required
              type="email"
              value={editForm.email}
              onChange={(event) =>
                setEditForm({ ...editForm, email: event.target.value })
              }
              className="w-full rounded-xl border border-border bg-input p-3 mb-4"
            />

            <label className="block text-sm font-medium mb-1">Status</label>
            <select
              value={editForm.status}
              onChange={(event) =>
                setEditForm({ ...editForm, status: event.target.value })
              }
              className="w-full rounded-xl border border-border bg-input p-3 mb-5"
            >
              <option value="approved">Active</option>
              <option value="pending">Pending</option>
              <option value="rejected">Inactive</option>
              <option value="suspended">Suspended</option>
            </select>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setEditStudent(null)}
                className="flex-1 rounded-xl border border-border py-2.5"
                disabled={saving}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex-1 rounded-xl bg-blue-600 text-white py-2.5 disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default Students;
