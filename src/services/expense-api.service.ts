import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { catchError, Observable, of } from 'rxjs';
import { ExpenseLine, Project } from '../app/add-note/add-note';
import { Category, ExpenseNote } from '../app/model/expense-note.model';

@Injectable({
  providedIn: 'root'
})
export class ExpenseApiService {

  private readonly BASE_URL = 'http://localhost:8888/api';
  private readonly PDF_URL = 'http://localhost:8082/api';

  constructor(private http: HttpClient) { }

  // =====================
  // UTILS - Récupération du token et de l'ID employé
  // =====================
  private getToken(): string {
    return localStorage.getItem('kc_token') || '';
  }

  private getEmployeeId(): string {
    return localStorage.getItem('employeeId') || '';
  }

  private getHeaders() {
    return {
      headers: {
        'Authorization': `Bearer ${this.getToken()}`
      }
    };
  }
  private getHeadersWithEmployeeId() {
    const token = this.getToken();
    const employeeId = this.getEmployeeId();
    let headers = new HttpHeaders({
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    });
    if (employeeId) {
      headers = headers.set('X-Employee-Id', employeeId);
    }
    return { headers };
  }

  // =====================
  // PROJECTS
  // =====================
  getProjects(): Observable<Project[]> {
    return this.http.get<any[]>(
      `${this.BASE_URL}/projects`,
      this.getHeadersWithEmployeeId()
    );
  }

  getProjectById(id: number): Observable<Project> {
    return this.http.get<Project>(
      `${this.BASE_URL}/projects/${id}`,
      this.getHeadersWithEmployeeId()
    );
  }

  getProjectsByDepartment(departmentId: number): Observable<Project[]> {
    return this.http.get<any[]>(
      `${this.BASE_URL}/projects/by-department/${departmentId}`,
      this.getHeadersWithEmployeeId()
    );
  }

  // =====================
  // CATEGORIES
  // =====================
  getCategories(): Observable<Category[]> {
    return this.http.get<any[]>(
      `${this.BASE_URL}/categories`,
      this.getHeadersWithEmployeeId()
    );
  }

  getCategoryById(id: number): Observable<Category> {
    return this.http.get<Category>(
      `${this.BASE_URL}/categories/${id}`,
      this.getHeadersWithEmployeeId()
    );
  }

  // =====================
  // EXPENSE NOTES
  // =====================
  submitExpenseNote(payload: any): Observable<any> {
    console.log('format envoyé !!!!!!', payload);
    return this.http.post(
      `${this.BASE_URL}/expenses`,
      payload,
      this.getHeadersWithEmployeeId()
    );
  }

  submitExpenseNoteWithFiles(formData: FormData): Observable<any> {
    console.log('Envoi FormData à:', `${this.BASE_URL}/expenses/upload`);

    // Pour FormData, on ne met pas Content-Type, mais on garde Authorization et X-Employee-Id
    const token = this.getToken();
    const employeeId = this.getEmployeeId();
    let headers = new HttpHeaders({
      'Authorization': `Bearer ${token}`
    });
    if (employeeId) {
      headers = headers.set('X-Employee-Id', employeeId);
    }

    return this.http.post(
      `${this.BASE_URL}/expenses/upload`,
      formData,
      {
        headers: headers,
        reportProgress: true,
        observe: 'body',
        responseType: 'json'
      }
    );
  }

  getNotesByEmployee(employeeId: string): Observable<any[]> {
    return this.http.get<any[]>(
      `${this.BASE_URL}/expenses/employee/${employeeId}`,
      this.getHeadersWithEmployeeId()
    );
  }

  getAllExpenseNotes(): Observable<ExpenseNote[]> {
    return this.http.get<any[]>(
      `${this.BASE_URL}/expenses`,
      this.getHeadersWithEmployeeId()
    );
  }

  getExpenseLines(noteId: number): Observable<any[]> {
    return this.http.get<any[]>(
      `${this.BASE_URL}/expenses/${noteId}/lines`,
      this.getHeadersWithEmployeeId()
    );
  }

  getExpenseNoteLines(noteId: number): Observable<ExpenseLine[]> {
    return this.http.get<ExpenseLine[]>(
      `${this.BASE_URL}/expenses/${noteId}/lines`,
      this.getHeadersWithEmployeeId()
    );
  }
  // Récupérer une note par ID
  getExpenseNoteById(noteId: number): Observable<ExpenseNote> {
    return this.http.get<ExpenseNote>(
      `${this.BASE_URL}/expenses/${noteId}`,
      this.getHeadersWithEmployeeId()
    );
  }
  validateExpenseNote(noteId: number): Observable<ExpenseNote> {
    return this.http.put<ExpenseNote>(
      `${this.BASE_URL}/expenses/validate/${noteId}`,
      {},
      this.getHeadersWithEmployeeId()
    );
  }

  refuseExpenseNote(noteId: number, comment: string): Observable<ExpenseNote> {
    return this.http.put<ExpenseNote>(
      `${this.BASE_URL}/expenses/refuse/${noteId}?comment=${encodeURIComponent(comment)}`,
      {},
      this.getHeadersWithEmployeeId()
    );
  }

  getTotalSpentByDate(employeeId: string, date: string): Observable<number> {
    return this.http.get<number>(
      `${this.BASE_URL}/expenses/total?employeeId=${employeeId}&date=${date}`,
      this.getHeadersWithEmployeeId()
    );
  }

  // =====================
  // GESTION DES FICHIERS
  // =====================
  downloadFile(employeeId: number | string, filePath: string): Observable<Blob> {
    const token = this.getToken();
    const empIdStr = employeeId.toString();
    const parts = filePath.split('/');
    const type = parts[0]; // "accords" or "factures"
    const filename = parts.slice(1).join('/');

    let headers = new HttpHeaders({
      'Authorization': `Bearer ${token}`
    });
    // Ajouter aussi X-Employee-Id si disponible (optionnel ici)
    const currentEmpId = this.getEmployeeId();
    if (currentEmpId) {
      headers = headers.set('X-Employee-Id', currentEmpId);
    }

    return this.http.get(
      `${this.BASE_URL}/expenses/files/${empIdStr}/${type}/${filename}`,
      {
        responseType: 'blob',
        headers: headers
      }
    );
  }

  getPreviewUrl(employeeId: string, filePath: string): string {
    const parts = filePath.split('/');
    const type = parts[0];
    const filename = parts.slice(1).join('/');

    const encodedEmployeeId = encodeURIComponent(employeeId);
    const encodedType = encodeURIComponent(type);
    const encodedFilename = encodeURIComponent(filename);

    return `${this.BASE_URL}/expenses/files/${encodedEmployeeId}/${encodedType}/${encodedFilename}`;
  }

  /**
   * Extrait le nom du fichier depuis un chemin
   */
  getFileName(filePath: string): string {
    if (!filePath) return '';
    const parts = filePath.split(/[\/\\]/);
    return parts[parts.length - 1];
  }

  /**
   * Vérifie si le fichier est visualisable (PDF, images)
   */
  isPreviewable(filename: string): boolean {
    return /\.(pdf|jpg|jpeg|png)$/i.test(filename);
  }

  /**
   * Ouvre un fichier dans un nouvel onglet
   */
  openFile(employeeId: string, filename: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const token = this.getToken();

      if (!token) {
        reject('Token manquant');
        return;
      }

      const url = this.getPreviewUrl(employeeId, filename);

      fetch(url, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Employee-Id': this.getEmployeeId() // optionnel
        }
      })
        .then(response => {
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          return response.blob();
        })
        .then(blob => {
          const blobUrl = window.URL.createObjectURL(blob);
          window.open(blobUrl, '_blank');
          setTimeout(() => window.URL.revokeObjectURL(blobUrl), 100);
          resolve();
        })
        .catch(error => {
          console.error('❌ Erreur ouverture fichier:', error);
          reject(error);
        });
    });
  }


  /**
 * Valide une note de frais avec commentaire optionnel
 */
  /**
   * Valide une note de frais avec commentaire optionnel
   */
  validateExpenseNoteWithComment(noteId: number, comment?: string): Observable<ExpenseNote> {
    let url = `${this.BASE_URL}/expenses/validate/${noteId}/with-comment`;
    if (comment && comment.trim()) {
      url += `?comment=${encodeURIComponent(comment)}`;
    }
    return this.http.put<ExpenseNote>(
      url,
      {},
      this.getHeaders()
    );
  }

  deleteNote(noteId: number, employeeId: string): Observable<any> {
    const url = `${this.BASE_URL}/expenses/${noteId}?employeeId=${employeeId}`;
    return this.http.delete(url, this.getHeadersWithEmployeeId());
  }

  updateExpenseNoteWithFiles(noteId: number, employeeId: string, formData: FormData): Observable<ExpenseNote> {
    const token = this.getToken();
    const headers = new HttpHeaders({
      'Authorization': `Bearer ${token}`
    }).set('X-Employee-Id', employeeId); // Optionnel

    return this.http.put<ExpenseNote>(
      `${this.BASE_URL}/expenses/${noteId}/upload?employeeId=${employeeId}`,
      formData,
      {
        headers: headers,
        reportProgress: true,
        observe: 'body',
        responseType: 'json'
      }
    );
  }
  // ✅ NOUVEAU : Récupère les notes par département
  getNotesByDepartment(departmentId: number): Observable<any[]> {
    return this.http.get<any[]>(
      `${this.BASE_URL}/expenses/department/${departmentId}`,
      this.getHeaders()
    );
  }// À AJOUTER dans votre ExpenseApiService

  // Récupérer les notes par statut
  getNotesByStatus(status: string): Observable<ExpenseNote[]> {
    return this.http.get<ExpenseNote[]>(
      `${this.BASE_URL}/expenses/status/${status}`,
      this.getHeaders()
    );
  }
  // =====================
  // AI DUPLICATE CHECK
  // =====================
  checkDuplicateWithAI(file: File): Observable<any> {
    const token = this.getToken();
    const employeeId = this.getEmployeeId();

    let headers = new HttpHeaders({
      'Authorization': `Bearer ${token}`
    });
    if (employeeId) {
      headers = headers.set('X-Employee-Id', employeeId);
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('employeeId', employeeId);

    return this.http.post<any>(
      `${this.BASE_URL}/ai/check-duplicate`,
      formData,
      { headers: headers }
    ).pipe(
      catchError(err => {
        console.warn('⚠️ AI service indisponible:', err);
        return of({ isDuplicate: false, reason: 'Service IA indisponible' });
      })
    );
  }

  // ========== NOUVELLES MÉTHODES POUR ADMIN ==========

  /**
   * Refus définitif par l'admin (commentaire obligatoire)
   */
  adminRejectExpenseNote(noteId: number, comment: string): Observable<ExpenseNote> {
    return this.http.put<ExpenseNote>(
      `${this.BASE_URL}/expenses/admin/reject/${noteId}?comment=${encodeURIComponent(comment)}`,
      {},
      this.getHeaders()
    );
  }

  /**
   * Remboursement par l'admin (commentaire optionnel)
   */
  adminReimburseExpenseNote(noteId: number, comment?: string): Observable<ExpenseNote> {
    let url = `${this.BASE_URL}/expenses/admin/reimburse/${noteId}`;
    if (comment && comment.trim()) {
      url += `?comment=${encodeURIComponent(comment)}`;
    }
    return this.http.put<ExpenseNote>(url, {}, this.getHeaders());
  }

  // ========== NOUVELLES MÉTHODES POUR MANAGER ==========

  /**
   * Validation par le manager (commentaire optionnel)
   */
  managerValidateExpenseNote(noteId: number, comment: string, managerId: string, managerName: string): Observable<ExpenseNote> {
    return this.http.put<ExpenseNote>(
      `${this.BASE_URL}/expenses/manager/validate/${noteId}?comment=${encodeURIComponent(comment)}&managerId=${encodeURIComponent(managerId)}&managerName=${encodeURIComponent(managerName)}`,
      {},
      this.getHeaders()
    );
  }

  /**
   * Refus par le manager (commentaire obligatoire)
   */
  managerRejectExpenseNote(noteId: number, comment: string, managerId: string, managerName: string): Observable<ExpenseNote> {
    return this.http.put<ExpenseNote>(
      `${this.BASE_URL}/expenses/manager/reject/${noteId}?comment=${encodeURIComponent(comment)}&managerId=${encodeURIComponent(managerId)}&managerName=${encodeURIComponent(managerName)}`,
      {},
      this.getHeaders()
    );
  }

  // =====================
  // DUPLICATE ALERTS
  // =====================

  // ✅ Sauvegarder les doublons détectés en base
  saveDuplicates(noteId: number, duplicates: {
    expenseLineId?: number | null;
    uploadedFile: string;
    duplicateFile: string;
    similarity: number;
  }[]): Observable<any> {
    return this.http.post<any>(
      `${this.BASE_URL}/expenses/${noteId}/duplicates`,
      duplicates,
      this.getHeadersWithEmployeeId()
    ).pipe(
      catchError(err => {
        console.warn('⚠️ Erreur sauvegarde doublons:', err);
        return of({ saved: 0 });
      })
    );
  }

  // ✅ Récupérer les doublons d'une note (pour le manager)
  getDuplicates(noteId: number): Observable<any[]> {
    return this.http.get<any[]>(
      `${this.BASE_URL}/expenses/${noteId}/duplicates`,
      this.getHeadersWithEmployeeId()
    ).pipe(
      catchError(err => {
        console.warn('⚠️ Erreur récupération doublons:', err);
        return of([]);
      })
    );
  }


  // =====================
  // AI FIELD EXTRACTION
  // =====================
  extractFieldsFromFile(file: File, fields: string[]): Observable<any> {
    const token = this.getToken();
    const employeeId = this.getEmployeeId();

    let headers = new HttpHeaders({
      'Authorization': `Bearer ${token}`
    });
    if (employeeId) {
      headers = headers.set('X-Employee-Id', employeeId);
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('fields', JSON.stringify(fields));

    return this.http.post<any>(
      `${this.BASE_URL}/ai/extract-fields`,
      formData,
      { headers }
    ).pipe(
      catchError(err => {
        console.warn('⚠️ AI extraction indisponible:', err);
        return of({ fields: {}, error: 'Service IA indisponible' });
      })
    );
  }


  // Dans ExpenseApiService
analyzeAccord(file: File): Observable<any> {
  const formData = new FormData();
  formData.append('file', file);
  return this.http.post('http://localhost:8888/api/ai/analyze-accord', formData);
}
analyzeCrossCheck(payload: any): Observable<any> {
  return this.http.post(
    'http://localhost:8888/analyze-cross-check',
    payload,
    this.getHeadersWithEmployeeId()
  );
}



compareAccordWithForm(accordFile: File, formData: any): Observable<any> {
  const token = this.getToken();
  const employeeId = this.getEmployeeId();
  let headers = new HttpHeaders({
    'Authorization': `Bearer ${token}`
  });
  if (employeeId) {
    headers = headers.set('X-Employee-Id', employeeId);
  }

  // Construire un objet complet avec les lignes détaillées
  const enrichedFormData = {
    ...formData,
    expenseLines: formData.expenseLines.map((line: any) => ({
      ...line,
      // Ajouter tous les champs dynamiques (ils sont déjà dans line via le formulaire)
      // Le backend Python recevra tout
    }))
  };

  const formDataToSend = new FormData();
  formDataToSend.append('file', accordFile);
  formDataToSend.append('formData', JSON.stringify(enrichedFormData));

  return this.http.post<any>(
    `${this.BASE_URL}/ai/compare-accord-form`,
    formDataToSend,
    { headers: headers }
  );
}

// Dans expense-api.service.ts
compareAccordWithFormFull(accordFile: File, formData: any): Observable<any> {
  const token = this.getToken();
  const employeeId = this.getEmployeeId();
  
  let headers = new HttpHeaders({
    'Authorization': `Bearer ${token}`
  });
  
  if (employeeId) {
    headers = headers.set('X-Employee-Id', employeeId);
  }
  
  const formDataToSend = new FormData();
  formDataToSend.append('file', accordFile);
  formDataToSend.append('form_data', JSON.stringify(formData));
  
  // ✅ Utiliser le nouvel endpoint unique
  return this.http.post<any>(
    `${this.BASE_URL}/ai/analyze-full`,
    formDataToSend,
    { headers: headers }
  );
}
}