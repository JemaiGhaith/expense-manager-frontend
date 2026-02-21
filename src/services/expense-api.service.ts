import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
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
  // UTILS - Récupération du token
  // =====================
  private getToken(): string {
    return localStorage.getItem('kc_token') || '';
  }

  private getHeaders() {
    return {
      headers: {
        'Authorization': `Bearer ${this.getToken()}`
      }
    };
  }

  // =====================
  // PROJECTS
  // =====================
  getProjects(): Observable<Project[]> {
    return this.http.get<any[]>(
      `${this.BASE_URL}/projects`,
      this.getHeaders()
    );
  }

  getProjectById(id: number): Observable<Project> {
    return this.http.get<Project>(
      `${this.BASE_URL}/projects/${id}`,
      this.getHeaders()
    );
  }

  getProjectsByDepartment(departmentId: number): Observable<Project[]> {
    return this.http.get<any[]>(
      `${this.BASE_URL}/projects/by-department/${departmentId}`,
      this.getHeaders()
    );
  }

  // =====================
  // CATEGORIES
  // =====================
  getCategories(): Observable<Category[]> {
    return this.http.get<any[]>(
      `${this.BASE_URL}/categories`,
      this.getHeaders()
    );
  }

  getCategoryById(id: number): Observable<Category> {
    return this.http.get<Category>(
      `${this.BASE_URL}/categories/${id}`,
      this.getHeaders()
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
      {
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.getToken()}`
        }
      }
    );
  }

  submitExpenseNoteWithFiles(formData: FormData): Observable<any> {
    console.log('Envoi FormData à:', `${this.BASE_URL}/expenses/upload`);
    
    return this.http.post(
      `${this.BASE_URL}/expenses/upload`, 
      formData, 
      {
        headers: {
          'Authorization': `Bearer ${this.getToken()}`
        },
        reportProgress: true,
        observe: 'body',
        responseType: 'json'
      }
    );
  }

  getNotesByEmployee(employeeId: string): Observable<any[]> {
    return this.http.get<any[]>(
      `${this.BASE_URL}/expenses/employee/${employeeId}`,
      this.getHeaders()
    );
  }

  getAllExpenseNotes(): Observable<ExpenseNote[]> {
    return this.http.get<any[]>(
      `${this.BASE_URL}/expenses`,
      this.getHeaders()
    );
  }

  getExpenseLines(noteId: number): Observable<any[]> {
    return this.http.get<any[]>(
      `${this.BASE_URL}/expenses/${noteId}/lines`,
      this.getHeaders()
    );
  }

  getExpenseNoteLines(noteId: number): Observable<ExpenseLine[]> {
    return this.http.get<ExpenseLine[]>(
      `${this.BASE_URL}/expenses/${noteId}/lines`,
      this.getHeaders()
    );
  }

  validateExpenseNote(noteId: number): Observable<ExpenseNote> {
    return this.http.put<ExpenseNote>(
      `${this.BASE_URL}/expenses/validate/${noteId}`,
      {},
      this.getHeaders()
    );
  }

  refuseExpenseNote(noteId: number, comment: string): Observable<ExpenseNote> {
    return this.http.put<ExpenseNote>(
      `${this.BASE_URL}/expenses/refuse/${noteId}?comment=${encodeURIComponent(comment)}`,
      {},
      this.getHeaders()
    );
  }

  getTotalSpentByDate(employeeId: string, date: string): Observable<number> {
    return this.http.get<number>(
      `${this.BASE_URL}/expenses/total?employeeId=${employeeId}&date=${date}`,
      this.getHeaders()
    );
  }

  // =====================
  // GESTION DES FICHIERS
  // =====================
// In your expense-api.service.ts
downloadFile(employeeId: number | string, filePath: string): Observable<Blob> {
  // filePath already contains the type folder (e.g., "accords/filename.pdf" or "factures/filename.pdf")
  const token = localStorage.getItem('kc_token');
  
  // Split the path to get type and filename
  const parts = filePath.split('/');
  const type = parts[0]; // "accords" or "factures"
  const filename = parts.slice(1).join('/'); // The rest of the path
  
  return this.http.get(
    `${this.BASE_URL}/expenses/files/${employeeId}/${type}/${filename}`,
    { 
      responseType: 'blob',
      headers: { Authorization: `Bearer ${token || ''}` }
    }
  );
}

getPreviewUrl(employeeId: string, filePath: string): string {
  const token = localStorage.getItem('kc_token');
  
  // Split the path to get type and filename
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
        headers: { 'Authorization': `Bearer ${token}` }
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

}