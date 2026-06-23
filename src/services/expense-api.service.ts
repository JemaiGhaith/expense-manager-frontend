import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { catchError, Observable, of } from 'rxjs';
import { ExpenseLine, Project } from '../app/add-note/add-note';
import { Category, ExpenseNote } from '../app/model/expense-note.model';

@Injectable({
  providedIn: 'root'
})
export class ExpenseApiService {

  private readonly BASE_URL = 'http://localhost:8888/api';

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
    console.log('Envoi FormData à:', `${this.BASE_URL}/expenses/submit`);

    const token = this.getToken();
    const employeeId = this.getEmployeeId();
    let headers = new HttpHeaders({
      'Authorization': `Bearer ${token}`
    });
    if (employeeId) {
      headers = headers.set('X-Employee-Id', employeeId);
    }

    return this.http.post(
      `${this.BASE_URL}/expenses/submit`,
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
    const type = parts[0];
    const filename = parts.slice(1).join('/');

    let headers = new HttpHeaders({
      'Authorization': `Bearer ${token}`
    });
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

  getFileName(filePath: string): string {
    if (!filePath) return '';
    const parts = filePath.split(/[\/\\]/);
    return parts[parts.length - 1];
  }

  isPreviewable(filename: string): boolean {
    return /\.(pdf|jpg|jpeg|png)$/i.test(filename);
  }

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
          'X-Employee-Id': this.getEmployeeId()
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
    }).set('X-Employee-Id', employeeId);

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

  getNotesByDepartment(departmentId: number): Observable<any[]> {
    return this.http.get<any[]>(
      `${this.BASE_URL}/expenses/department/${departmentId}`,
      this.getHeaders()
    );
  }

  getNotesByStatus(status: string): Observable<ExpenseNote[]> {
    return this.http.get<ExpenseNote[]>(
      `${this.BASE_URL}/expenses/status/${status}`,
      this.getHeaders()
    );
  }

  // =====================
  // AI DUPLICATE CHECK (standard)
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

  // ========== ADMIN METHODS (WITH CURRENCY PARAMETERS) ==========
  adminRejectExpenseNote(
    noteId: number,
    comment: string,
    displayCurrency?: string,
    exchangeRate?: number
  ): Observable<ExpenseNote> {
    let params = new HttpParams()
      .set('comment', comment);
    if (displayCurrency) {
      params = params.set('displayCurrency', displayCurrency);
    }
    if (exchangeRate !== undefined && exchangeRate !== null) {
      params = params.set('exchangeRate', exchangeRate.toString());
    }
    return this.http.put<ExpenseNote>(
      `${this.BASE_URL}/expenses/admin/reject/${noteId}`,
      {},
      { params, ...this.getHeaders() }
    );
  }

  adminReimburseExpenseNote(noteId: number, comment?: string): Observable<ExpenseNote> {
    let url = `${this.BASE_URL}/expenses/admin/reimburse/${noteId}`;
    if (comment && comment.trim()) {
      url += `?comment=${encodeURIComponent(comment)}`;
    }
    return this.http.put<ExpenseNote>(url, {}, this.getHeaders());
  }

  // ========== MANAGER METHODS (WITH CURRENCY PARAMETERS) ==========
  managerValidateExpenseNote(
    noteId: number,
    comment: string,
    managerId: string,
    managerName: string,
    displayCurrency?: string,
    exchangeRate?: number
  ): Observable<ExpenseNote> {
    let params = new HttpParams()
      .set('comment', comment)
      .set('managerId', managerId)
      .set('managerName', managerName);
    if (displayCurrency) {
      params = params.set('displayCurrency', displayCurrency);
    }
    if (exchangeRate !== undefined && exchangeRate !== null) {
      params = params.set('exchangeRate', exchangeRate.toString());
    }
    return this.http.put<ExpenseNote>(
      `${this.BASE_URL}/expenses/manager/validate/${noteId}`,
      {},
      { params, ...this.getHeaders() }
    );
  }

  managerRejectExpenseNote(
    noteId: number,
    comment: string,
    managerId: string,
    managerName: string,
    displayCurrency?: string,
    exchangeRate?: number
  ): Observable<ExpenseNote> {
    let params = new HttpParams()
      .set('comment', comment)
      .set('managerId', managerId)
      .set('managerName', managerName);
    if (displayCurrency) {
      params = params.set('displayCurrency', displayCurrency);
    }
    if (exchangeRate !== undefined && exchangeRate !== null) {
      params = params.set('exchangeRate', exchangeRate.toString());
    }
    return this.http.put<ExpenseNote>(
      `${this.BASE_URL}/expenses/manager/reject/${noteId}`,
      {},
      { params, ...this.getHeaders() }
    );
  }

  // =====================
  // DUPLICATE ALERTS
  // =====================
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

  // =====================
  // ACCORD ANALYSIS (port 8000 via backend)
  // =====================
  analyzeAccord(file: File): Observable<any> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post(`${this.BASE_URL}/ai/analyze-accord`, formData);
  }

  analyzeCrossCheck(payload: any): Observable<any> {
    return this.http.post(
      `${this.BASE_URL}/ai/analyze-cross-check`,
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

    const enrichedFormData = {
      ...formData,
      expenseLines: formData.expenseLines.map((line: any) => ({ ...line }))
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

  compareAccordWithFormFull(accordFile: File, formData: any): Observable<any> {
    const token = this.getToken();
    const employeeId = this.getEmployeeId();
    let headers = new HttpHeaders({
      'Authorization': `Bearer ${token}`
    });
    if (employeeId) {
      headers = headers.set('X-Employee-Id', employeeId);
    }

    const fd = new FormData();
    fd.append('file', accordFile);
    fd.append('form_data', JSON.stringify(formData));

    return this.http.post<any>(
      `${this.BASE_URL}/ai/analyze-full`,
      fd,
      { headers: headers }
    );
  }

  // =====================
  // INTERNAL NOTES (from first version)
  // =====================
  getInternalHistory(noteId: number): Observable<any[]> {
    return this.http.get<any[]>(
      `${this.BASE_URL}/expenses/${noteId}/internal-notes`,
      this.getHeaders()
    );
  }

  addInternalNote(noteId: number, payload: { content: string; authorName: string }): Observable<any> {
    const token = this.getToken();
    console.log('Token envoyé :', token ? 'présent' : 'ABSENT');
    const headers = new HttpHeaders({
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    });
    return this.http.post(
      `${this.BASE_URL}/expenses/${noteId}/internal-notes`,
      payload,
      { headers }
    );
  }

  // =====================
  // ACCORD DUPLICATE DETECTION (from second version)
  // =====================
  /**
   * Check duplicate for an accord file, optionally providing a known accord reference.
   * Uses endpoint /ai/check-duplicate-accord
   */
  checkDuplicateAccordWithRef(file: File, accordReference?: string): Observable<any> {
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
    if (accordReference) {
      formData.append('accord_reference', accordReference);
    }

    return this.http.post<any>(
      `${this.BASE_URL}/ai/check-duplicate-accord`,
      formData,
      { headers: headers }
    ).pipe(
      catchError(err => {
        console.warn('⚠️ Service de détection accord indisponible:', err);
        return of({ duplicate: false, reason: 'Service IA indisponible' });
      })
    );
  }

  /**
   * Extract accord reference from a file using AI.
   * Uses endpoint /ai/extract-accord-ref
   */
  extractAccordReference(file: File): Observable<{ accord_reference: string | null }> {
    const token = this.getToken();
    const employeeId = this.getEmployeeId();
    const formData = new FormData();
    formData.append('file', file);
    let headers = new HttpHeaders({ 'Authorization': `Bearer ${token}` });
    if (employeeId) headers = headers.set('X-Employee-Id', employeeId);

    return this.http.post<{ accord_reference: string | null }>(
      `${this.BASE_URL}/ai/extract-accord-ref`,
      formData,
      { headers }
    ).pipe(
      catchError(() => of({ accord_reference: null }))
    );
  }

  /**
   * Dedicated accord duplicate check that can return reason (exact_match, same_reference, etc.)
   * Uses endpoint /ai/check-accord-duplicate
   */
  checkDuplicateAccordWithAI(file: File): Observable<any> {
    const token = this.getToken();
    const employeeId = this.getEmployeeId();

    let headers = new HttpHeaders({ 'Authorization': `Bearer ${token}` });
    if (employeeId) headers = headers.set('X-Employee-Id', employeeId);

    const formData = new FormData();
    formData.append('file', file);

    return this.http.post<any>(
      `${this.BASE_URL}/ai/check-accord-duplicate`,
      formData,
      { headers }
    ).pipe(
      catchError(err => {
        console.warn('⚠️ AI accord duplicate service unavailable:', err);
        return of({ isDuplicate: false, reason: 'Service IA indisponible' });
      })
    );
  }
  // =====================
// AI SPECIFIC FIELDS EXTRACTION (via Gateway)
// =====================
/**
 * Extrait exactement les champs demandés depuis une facture
 * Appelle le gateway Spring Boot qui relaye vers Python
 * 
 * @param file - Le fichier facture (image, PDF, etc.)
 * @param fields - Liste des champs à extraire (ex: ['numero_facture', 'nom_restaurant'])
 * @returns Observable avec les champs extraits
 */
extractSpecificFields(file: File, fields: string[]): Observable<any> {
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
  formData.append('fields_json', JSON.stringify(fields));

  return this.http.post<any>(
    `${this.BASE_URL}/ai/extract-specific-fields`,
    formData,
    { headers }
  ).pipe(
    catchError(err => {
      console.warn('⚠️ AI extraction spécifique indisponible:', err);
      const fallbackFields: Record<string, any> = {};
      fields.forEach(f => fallbackFields[f] = null);
      return of({ fields: fallbackFields, error: 'Service IA indisponible', success: false });
    })
  );
}
// =====================
// AI SPECIFIC FIELDS EXTRACTION WITH SELECT OPTIONS (via Gateway)
// =====================
/**
 * Extrait exactement les champs demandés depuis une facture
 * avec les options SELECT pour guider le LLM
 * 
 * @param file - Le fichier facture (image, PDF, etc.)
 * @param fields - Liste des champs à extraire
 * @param selectOptions - Dictionnaire des champs SELECT avec leurs options autorisées
 * @returns Observable avec les champs extraits
 */
extractSpecificFieldsWithOptions(file: File, fields: string[], selectOptions: Record<string, string[]>): Observable<any> {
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
  formData.append('fields_json', JSON.stringify(fields));
  formData.append('select_options', JSON.stringify(selectOptions));

  return this.http.post<any>(
    `${this.BASE_URL}/ai/extract-specific-fields`,
    formData,
    { headers }
  ).pipe(
    catchError(err => {
      console.warn('⚠️ AI extraction spécifique indisponible:', err);
      const fallbackFields: Record<string, any> = {};
      fields.forEach(f => fallbackFields[f] = null);
      return of({ fields: fallbackFields, error: 'Service IA indisponible', success: false });
    })
  );
}
}