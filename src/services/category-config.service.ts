// src/app/services/category-config.service.ts
import { Injectable } from '@angular/core';

export interface CategoryField {
  name: string;
  label: string;
  type: 'text' | 'number' | 'date' | 'select' | 'checkbox';
  required: boolean;
  placeholder?: string;
  options?: { value: string, label: string }[]; // Pour les select
  defaultValue?: any;
  validation?: {
    min?: number;
    max?: number;
    pattern?: string;
  };
}

export interface CategoryConfig {
  id: number;
  type: string;
  name: string;
  fields: CategoryField[];
}

@Injectable({
  providedIn: 'root'
})
export class CategoryConfigService {
  
  private categoryConfigs: CategoryConfig[] = [
    {
      id: 1,
      type: 'TRANSPORT',
      name: 'Transport',
      fields: [
        {
          name: 'departureCity',
          label: 'Ville de départ',
          type: 'text',
          required: true,
          placeholder: 'Ex: Tunis'
        },
        {
          name: 'destinationCity',
          label: 'Ville de destination',
          type: 'text',
          required: true,
          placeholder: 'Ex: Sfax'
        },
        {
          name: 'transportType',
          label: 'Type de transport',
          type: 'select',
          required: true,
          options: [
            { value: 'TRAIN', label: 'Train' },
            { value: 'AVION', label: 'Avion' },
            { value: 'TAXI', label: 'Taxi' },
            { value: 'METRO', label: 'Métro/Bus' }
          ]
        }
      ]
    },
    {
      id: 2,
      type: 'HEBERGEMENT',
      name: 'Hébergement',
      fields: [
        {
          name: 'hotelName',
          label: 'Nom de l\'hôtel',
          type: 'text',
          required: true,
          placeholder: 'Ex: Hotel Africa'
        },
        {
          name: 'nightsCount',
          label: 'Nombre de nuits',
          type: 'number',
          required: true,
          defaultValue: 1,
          validation: { min: 1, max: 30 }
        },
        {
          name: 'roomType',
          label: 'Type de chambre',
          type: 'select',
          required: false,
          options: [
            { value: 'SINGLE', label: 'Single' },
            { value: 'DOUBLE', label: 'Double' },
            { value: 'SUITE', label: 'Suite' }
          ]
        }
      ]
    },
    {
      id: 3,
      type: 'RESTAURATION',
      name: 'Restauration',
      fields: [
        {
          name: 'mealType',
          label: 'Type de repas',
          type: 'select',
          required: true,
          options: [
            { value: 'DEJEUNER', label: 'Déjeuner' },
            { value: 'DINER', label: 'Dîner' },
            { value: 'PETIT_DEJEUNER', label: 'Petit déjeuner' }
          ]
        },
        {
          name: 'personsCount',
          label: 'Nombre de personnes',
          type: 'number',
          required: true,
          defaultValue: 1,
          validation: { min: 1, max: 20 }
        },
        {
          name: 'restaurantName',
          label: 'Nom du restaurant',
          type: 'text',
          required: false,
          placeholder: 'Ex: Dar El Jeld'
        }
      ]
    },
    {
      id: 4,
      type: 'CARBURANT',
      name: 'Carburant',
      fields: [
        {
          name: 'kilometers',
          label: 'Kilométrage',
          type: 'number',
          required: true,
          placeholder: 'Ex: 150',
          validation: { min: 1 }
        },
        {
          name: 'vehicle',
          label: 'Véhicule concerné',
          type: 'text',
          required: true,
          placeholder: 'Ex: Voiture de société XY-1234'
        },
        {
          name: 'fuelType',
          label: 'Type de carburant',
          type: 'select',
          required: false,
          options: [
            { value: 'ESSENCE', label: 'Essence' },
            { value: 'DIESEL', label: 'Diesel' },
            { value: 'ELECTRICITE', label: 'Électricité' }
          ]
        }
      ]
    },
    {
      id: 5,
      type: 'FRAIS_DIVERS',
      name: 'Frais professionnels divers',
      fields: [
        {
          name: 'details',
          label: 'Détails supplémentaires',
          type: 'text',
          required: true,
          placeholder: 'Décrivez ces frais en détail'
        }
      ]
    }
  ];

  getCategoryConfig(categoryId: number): CategoryConfig | undefined {
    return this.categoryConfigs.find(config => config.id === categoryId);
  }

  getCategoryConfigByType(type: string): CategoryConfig | undefined {
    return this.categoryConfigs.find(config => config.type === type);
  }

  getAllConfigs(): CategoryConfig[] {
    return this.categoryConfigs;
  }
}