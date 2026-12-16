'use client';
import type { ActionResult } from '@/lib/types';

/** A SweetAlert2 question. It stays open with a spinner while deleting, and shows the problem if that fails. True when deleted. */
export async function confirmDelete(title: string, text: string, work: () => Promise<ActionResult>) {
  const { default: Swal } = await import('sweetalert2'); // loaded at the first delete, not with the page
  const answer = await Swal.fire({
    title, text, icon: 'warning', showCancelButton: true, focusCancel: true, reverseButtons: true, // "text" is never read as HTML
    confirmButtonText: 'Yes, delete', cancelButtonText: 'No, keep it', confirmButtonColor: '#9a4434', cancelButtonColor: '#6b776d',
    customClass: { popup: 'roomly-alert' }, showLoaderOnConfirm: true, allowOutsideClick: () => !Swal.isLoading(), allowEscapeKey: () => !Swal.isLoading(),
    preConfirm: async () => {
      const result = await work().catch((): ActionResult => ({ ok: false, error: 'No connection. Please try again.' }));
      if (result.ok) return true;
      Swal.showValidationMessage(result.error);
      return false;
    },
  });
  if (answer.isConfirmed) void Swal.fire({ title: 'Deleted', icon: 'success', timer: 1500, showConfirmButton: false, customClass: { popup: 'roomly-alert' } });
  return answer.isConfirmed;
}
